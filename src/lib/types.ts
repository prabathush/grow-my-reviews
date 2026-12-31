export type Tone = "friendly" | "formal";
export type Kind = "first" | "reminder";
export type Status = "draft" | "approved" | "sent" | "skipped";
export type Channel = "sms" | "email";
export type Source = "ai" | "stand_in";

export type Practice = {
  id: string;
  name: string;
  review_url: string | null;
  tone: Tone;
  reminder_days: number;
};

export type ReviewRequest = {
  id: string;
  patient_id: string;
  kind: Kind;
  channel: Channel;
  body: string;
  source: Source;
  status: Status;
  written_at: string;
  approved_at: string | null;
  sent_at: string | null;
};

export type Patient = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  visit_date: string;
  do_not_contact: boolean;
  reviewed_at: string | null;
  created_at: string;
};

export type PatientWithRequests = Patient & { review_requests: ReviewRequest[] };
export type RequestWithPatient = ReviewRequest & { patients: Patient };

export type Result<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string };
