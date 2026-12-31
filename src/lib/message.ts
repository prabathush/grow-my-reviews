import type { Channel, Kind, Tone } from "./types";

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const SMS_FOOTER = "Reply STOP to opt out.";
export const EMAIL_FOOTER = "Prefer not to hear from us? Just reply and let us know.";

/** The AI writes the words. The link and opt-out line are always added by code, so they can never be wrong. */
export function compose(text: string, reviewUrl: string, channel: Channel) {
  return `${text.trim()}\n\n${reviewUrl}\n\n${channel === "sms" ? SMS_FOOTER : EMAIL_FOOTER}`;
}

const REWARD =
  /\b(discounts?|gift ?cards?|coupons?|raffles?|prizes?|rewards?|free (cleaning|whitening|gift|visit|exam)|\d+ ?% off|\$ ?\d+|in exchange for|enter to win)\b/i;
const STEERING =
  /\b(5|five)[- ]?stars?\b|\b(positive|good|great|glowing) (google )?review\b|\bif you (were|are|had|enjoyed|loved|liked)\b[^.!?]*\breview\b/i;
const CLINICAL =
  /\b(cleaning|filling|crown|root canal|extraction|implants?|braces|whitening|x-?rays?|cavit(y|ies)|gums?|treatment|procedure|surgery|diagnosis|dentures?|veneers?|invisalign|pain)\b/i;

/** Google and FTC rules: no rewards, and no asking only for good reviews. Applied to AI text and owner edits. */
export function policyProblem(text: string): string | null {
  if (REWARD.test(text)) return "Google doesn’t allow offering anything in return for a review.";
  if (STEERING.test(text)) return "Ask for an honest review, not a good one. Google removes reviews that were steered.";
  return null;
}

/** Stricter check for AI text: also nothing about the visit itself, and no links of its own. */
export function draftProblem(text: string, channel: Channel): string | null {
  const t = text.trim();
  if (!t) return "The message is empty.";
  if (t.length > (channel === "sms" ? 320 : 700)) return "The message is too long.";
  if (/https?:|www\.|\[[^\]]*\]|\{\{/i.test(t)) return "The message contains a link or a placeholder.";
  if (CLINICAL.test(t)) return "The message mentions treatment details.";
  return policyProblem(t);
}

export function editProblem(body: string, reviewUrl: string): string | null {
  if (!body.trim()) return "The message can’t be empty.";
  if (body.length > 1500) return "Keep the message under 1,500 characters.";
  if (!body.includes(reviewUrl)) return "Keep your Google review link in the message, so patients can reach it.";
  return policyProblem(body);
}

/** Used only when the AI is unavailable. Always labelled as a stand-in message in the app. */
export function standInText(name: string, practice: string, tone: Tone, kind: Kind) {
  const n = firstName(name);
  if (kind === "reminder") {
    return tone === "formal"
      ? `Hello ${n}, this is a brief reminder from ${practice}. If you have a moment, we would appreciate your honest review on Google.`
      : `Hi ${n}, just a quick nudge from all of us at ${practice}. If you have a minute, we’d love to hear how your visit went.`;
  }
  return tone === "formal"
    ? `Hello ${n}, thank you for visiting ${practice}. We would be grateful if you would share your experience in a short Google review.`
    : `Hi ${n}, thanks so much for coming in to see us at ${practice}! If you have a minute, we’d love to hear about your visit in a quick Google review.`;
}

export const emailSubject = (practice: string, kind: Kind) =>
  kind === "reminder" ? `A quick reminder from ${practice}` : `Thank you from ${practice}`;
