// Creates the test login with made-up patients. Run on your own computer: npm run seed
// Safe to run again: it resets the demo practices to their starting point and touches nothing else.
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_EMAIL, DEMO_PASSWORD } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !DEMO_EMAIL || !DEMO_PASSWORD) {
  console.error("Fill in SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_EMAIL and DEMO_PASSWORD in .env.local first.");
  process.exit(1);
}
const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();

const LINK = "https://g.page/r/bright-smiles-demo/review";
const sms = (text) => `${text}\n\n${LINK}\n\nReply STOP to opt out.`;
const email = (text) => `${text}\n\n${LINK}\n\nPrefer not to hear from us? Just reply and let us know.`;

// [name, phone, email, visited days ago, message, sent days ago, reviewed]
const HISTORY = [
  ["Hannah Brooks", "+15555550101", null, 9, "Hi Hannah, it was lovely to see you at Bright Smiles Dental. If you have a minute, we’d really value your honest thoughts about your visit.", 8, true],
  ["Leo Castellano", "+15555550102", null, 7, "Hi Leo, thanks for coming in to Bright Smiles Dental. A quick Google review helps neighbors who are looking for a dentist, and we’d love to hear how your visit went.", 6, true],
  ["Aisha Rahman", null, "aisha.rahman@example.com", 6, "Hi Aisha,\n\nThank you for visiting us at Bright Smiles Dental. If you have a moment, we would love to hear how your visit went. It only takes a minute.", 5, false],
  ["Walter Nguyen", "+15555550104", null, 5, "Hi Walter, this is the team at Bright Smiles Dental. Thanks for coming in. Would you share a few honest words about your visit?", 4, false],
];
// Left without a message on purpose, so the AI writes them live in the demo.
const TODAY = [
  ["Maria Alvarez", "+15555550142", null, 1],
  ["James Whitfield", null, "james.whitfield@example.com", 1],
  ["Priya Raman", "+15555550178", null, 1],
];

async function practiceFor(address, name) {
  const created = await admin.auth.admin.createUser({
    email: address, password: DEMO_PASSWORD, email_confirm: true, user_metadata: { practice_name: name },
  });
  let id = created.data?.user?.id;
  if (!id) {
    for (let page = 1; !id; page++) {
      const { users } = must(await admin.auth.admin.listUsers({ page, perPage: 200 }));
      if (!users.length) throw new Error(created.error?.message ?? `Could not create ${address}`);
      id = users.find((u) => u.email === address)?.id;
    }
    must(await admin.auth.admin.updateUserById(id, { password: DEMO_PASSWORD }));
  }
  const [practice] = must(await admin.from("practices")
    .update({ name, review_url: LINK, tone: "friendly", reminder_days: 3 }).eq("owner_id", id).select("id"));
  must(await admin.from("patients").delete().eq("practice_id", practice.id));
  return practice.id;
}

const main = await practiceFor(DEMO_EMAIL, "Bright Smiles Dental");
for (const [name, phone, mail, visited, text, sent, reviewed] of HISTORY) {
  const [p] = must(await admin.from("patients").insert({
    practice_id: main, name, phone, email: mail, visit_date: ago(visited).slice(0, 10),
    created_at: ago(sent + 0.2), reviewed_at: reviewed ? ago(sent - 1) : null,
  }).select("id"));
  must(await admin.from("review_requests").insert({
    practice_id: main, patient_id: p.id, channel: phone ? "sms" : "email", body: phone ? sms(text) : email(text),
    source: "stand_in", status: "sent", written_at: ago(sent + 0.1), approved_at: ago(sent + 0.05), sent_at: ago(sent),
  }));
}
for (const [name, phone, mail, visited] of TODAY) {
  must(await admin.from("patients").insert({ practice_id: main, name, phone, email: mail, visit_date: ago(visited).slice(0, 10) }));
}

// A second practice, so anyone can check that neither one sees the other's patients.
const second = DEMO_EMAIL.replace("@", "+second@");
const other = await practiceFor(second, "Lakeside Family Dentistry");
must(await admin.from("patients").insert({ practice_id: other, name: "Olivia Grant", phone: "+15555550190", email: null, visit_date: ago(2).slice(0, 10) }));

console.log(`Demo ready.\n  ${DEMO_EMAIL}  (Bright Smiles Dental)\n  ${second}  (Lakeside Family Dentistry, same password)`);
