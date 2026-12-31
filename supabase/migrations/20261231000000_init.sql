-- Grow My Reviews: schema, tenant isolation and the approval state machine.
-- Two rules live here rather than in app code, so a bug in the app cannot break them:
--   1. A practice can only ever read or write its own rows (row level security).
--   2. A message can only be sent after it has been approved (guard_request trigger).

create type public.tone as enum ('friendly', 'formal');
create type public.request_kind as enum ('first', 'reminder');
create type public.request_status as enum ('draft', 'approved', 'sent', 'skipped');
create type public.request_channel as enum ('sms', 'email');
create type public.request_source as enum ('ai', 'stand_in');

create table public.practices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  review_url text check (review_url ~ '^https://' and char_length(review_url) <= 500),
  tone public.tone not null default 'friendly',
  reminder_days int not null default 3 check (reminder_days between 1 and 30),
  created_at timestamptz not null default now()
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  phone text check (phone ~ '^\+1[0-9]{10}$'),
  email text check (char_length(email) <= 200),
  visit_date date not null,
  do_not_contact boolean not null default false,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (phone is not null or email is not null),
  unique (id, practice_id)
);
create unique index patients_phone_once on public.patients (practice_id, phone, lower(name)) where phone is not null;
create unique index patients_email_once on public.patients (practice_id, lower(email), lower(name)) where email is not null;

create table public.review_requests (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null references public.practices (id) on delete cascade,
  patient_id uuid not null,
  kind public.request_kind not null default 'first',
  channel public.request_channel not null,
  body text not null check (char_length(body) between 1 and 1500),
  source public.request_source not null,
  status public.request_status not null default 'draft',
  written_at timestamptz not null default now(),
  approved_at timestamptz,
  sent_at timestamptz,
  -- The composite key means a request can never point at another practice's patient.
  foreign key (patient_id, practice_id) references public.patients (id, practice_id) on delete cascade,
  -- One request and at most one reminder per patient. Nobody gets pestered.
  unique (patient_id, kind)
);
create index review_requests_by_status on public.review_requests (practice_id, status);

create table public.ai_usage (
  practice_id uuid not null references public.practices (id) on delete cascade,
  day date not null default current_date,
  used int not null default 0,
  primary key (practice_id, day)
);

-- Which practice does the signed-in user own?
create function public.my_practice_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.practices where owner_id = (select auth.uid())
$$;

-- Creating an account creates the practice.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.practices (owner_id, name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'practice_name'), ''), 'My practice'), 80));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- The approval rule. draft -> approved -> sent, and nothing skips a step.
create function public.guard_request() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Only the demo seed script (service role / direct SQL) may backdate history.
  if coalesce(auth.role(), 'service_role') = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'New messages must start as a draft';
    end if;
    new.written_at := now();
    new.approved_at := null;
    new.sent_at := null;
    return new;
  end if;

  if old.status = 'sent' then
    raise exception 'A sent message cannot be changed';
  end if;
  if (new.practice_id, new.patient_id, new.kind) is distinct from (old.practice_id, old.patient_id, old.kind) then
    raise exception 'A message cannot be moved to another patient';
  end if;
  if (new.body, new.channel) is distinct from (old.body, old.channel)
     and not (old.status = 'draft' and new.status = 'draft') then
    raise exception 'Only a draft can be edited';
  end if;

  new.written_at := old.written_at;
  new.approved_at := old.approved_at;
  new.sent_at := old.sent_at;

  if new.status = old.status then
    return new;
  elsif old.status = 'draft' and new.status = 'approved' then
    new.approved_at := now();
  elsif old.status = 'approved' and new.status = 'draft' then
    new.approved_at := null;
  elsif old.status = 'approved' and new.status = 'sent' then
    if exists (select 1 from public.patients p where p.id = new.patient_id and p.do_not_contact) then
      raise exception 'This patient asked not to be contacted';
    end if;
    new.sent_at := now();
  elsif (old.status, new.status) in (('draft', 'skipped'), ('skipped', 'draft')) then
    null;
  else
    raise exception 'A message must be approved before it is sent';
  end if;
  return new;
end $$;
create trigger guard_request before insert or update on public.review_requests
  for each row execute function public.guard_request();

-- Daily cap on AI messages per practice, so a public demo cannot run up a bill.
create function public.claim_ai_credit() returns boolean
language plpgsql security definer set search_path = '' as $$
declare pid uuid := public.my_practice_id(); n int;
begin
  if pid is null then return false; end if;
  insert into public.ai_usage as u (practice_id, day, used) values (pid, current_date, 1)
  on conflict (practice_id, day) do update set used = u.used + 1
  returning used into n;
  return n <= 200;
end $$;

alter table public.practices enable row level security;
alter table public.patients enable row level security;
alter table public.review_requests enable row level security;
alter table public.ai_usage enable row level security; -- no policies: only claim_ai_credit() touches it

create policy "read own practice" on public.practices for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "update own practice" on public.practices for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "own patients" on public.patients for all to authenticated
  using (practice_id = (select public.my_practice_id()))
  with check (practice_id = (select public.my_practice_id()));

create policy "read own requests" on public.review_requests for select to authenticated
  using (practice_id = (select public.my_practice_id()));
create policy "write own requests" on public.review_requests for insert to authenticated
  with check (practice_id = (select public.my_practice_id()));
create policy "change own requests" on public.review_requests for update to authenticated
  using (practice_id = (select public.my_practice_id()))
  with check (practice_id = (select public.my_practice_id()));

revoke all on public.practices, public.patients, public.review_requests, public.ai_usage from anon, authenticated;
grant select on public.practices to authenticated;
grant update (name, review_url, tone, reminder_days) on public.practices to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update on public.review_requests to authenticated;
grant all on public.practices, public.patients, public.review_requests, public.ai_usage to service_role;

revoke execute on function public.claim_ai_credit(), public.my_practice_id(), public.handle_new_user(), public.guard_request() from public, anon;
grant execute on function public.claim_ai_credit(), public.my_practice_id() to authenticated;
