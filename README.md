# Grow My Reviews

Helps a dental practice get more Google reviews with a few minutes' work a day. Add the patients who came in, AI writes each one a short review request, and the owner approves before anything goes out.

Sending is simulated in this version. No texts or emails leave the app. All demo patients are made up.

## What it does

- **Sign in.** Each practice has its own account and sees only its own data.
- **Add patients** one at a time or from a CSV (`public/sample-patients.csv` shows the format).
- **AI writes the request** with Claude, in the practice's name, with its Google review link.
- **The owner approves** one by one or all at once. They can also edit, rewrite or skip a message.
- **Dashboard** with how many requests were written, approved and sent.
- **Extras:** one optional reminder per patient, a friendly or formal tone, and a "Do not contact" switch.

## Decisions worth knowing

- **The database enforces the two rules that matter.** Row level security keeps practices apart, and a trigger only lets a message go `draft → approved → sent`. A bug in the app can't break either one. See `supabase/migrations`.
- **The AI sees a first name and the practice name.** Never a surname, phone, email or visit date.
- **Code adds the review link, not the AI**, so the link can't be wrong.
- **Messages follow Google's review rules.** No rewards, and no asking only for good reviews. AI text and the owner's edits are both checked.
- **If the AI is unavailable**, the app uses a stand-in message and labels it clearly.

## Run it

You need Node 20.9 or newer, a Supabase project and a Claude API key.

1. `npm install`
2. In Supabase, open the SQL editor and run `supabase/migrations/20261231000000_init.sql`.
3. In Supabase, go to Authentication, then Sign In / Providers, then Email, and turn off **Confirm email**. This version has no email confirmation page yet.
4. Copy `.env.example` to `.env.local` and fill it in.
5. `npm run seed` creates the demo practice. Run it again any time to reset the demo.
6. `npm run dev`

## Tests

`npm test` runs the message rules, the AI writer against a fake server, and the real database migration in an in-memory Postgres. The database tests try to read another practice's data and to send unapproved messages, and check that both are refused.

## Known limits

- Sending is simulated, and "Reply STOP" isn't connected to anything yet. Staff use "Do not contact" instead.
- Google doesn't share who left a review, so staff mark it by hand.
- There is no password reset, and one login per practice.
- Lists show the newest 1,000 patients and messages.
