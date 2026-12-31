import { describe, expect, it } from "vitest";
import { compose, draftProblem, editProblem, standInText } from "../src/lib/message";
import { cleanPatient, normalizeDate, normalizePhone, parsePatientCsv, reviewUrlProblem } from "../src/lib/patient-input";

const URL_ = "https://g.page/r/demo/review";

describe("message rules", () => {
  it.each([
    ["Leave a review and get a $10 gift card", "return"],
    ["Please leave us a 5-star review", "honest"],
    ["If you enjoyed your visit, please leave a review", "honest"],
    ["Hope the root canal went well! Leave a review", "treatment"],
    ["Review us at https://evil.example", "link"],
    ["Hi [Name], thanks", "placeholder"],
  ])("rejects %s", (t, why) => expect(draftProblem(t, "sms")).toContain(why));
  it("accepts every stand-in message", () => {
    for (const tone of ["friendly", "formal"] as const)
      for (const kind of ["first", "reminder"] as const)
        expect(draftProblem(standInText("Ana Diaz", "Bright Smiles", tone, kind), "sms")).toBeNull();
  });
  it("always includes the review link", () => expect(compose("Hi", URL_, "sms")).toContain(URL_));
  it("stops an edit that removes the link or adds a reward", () => {
    expect(editProblem("Hi there", URL_)).toContain("link");
    expect(editProblem(`Get 10% off ${URL_}`, URL_)).toContain("return");
    expect(editProblem(`Hi Ana ${URL_}`, URL_)).toBeNull();
  });
});

describe("patient input", () => {
  it("normalizes US phones", () => {
    expect(normalizePhone("(555) 555-0101")).toBe("+15555550101");
    expect(normalizePhone("+1 555.555.0101")).toBe("+15555550101");
    expect(normalizePhone("12345")).toBeNull();
  });
  it("reads US and ISO dates and rejects impossible ones", () => {
    expect(normalizeDate("12/30/2026")).toBe("2026-12-30");
    expect(normalizeDate("2026-1-5")).toBe("2026-01-05");
    expect(normalizeDate("02/30/2026")).toBeNull();
  });
  it("needs a phone or an email", () =>
    expect(cleanPatient({ name: "A", phone: "", email: "", visit_date: "2026-01-01" })).toHaveProperty("errors.phone"));
  it("rejects future visits", () =>
    expect(cleanPatient({ name: "A", phone: "", email: "a@b.co", visit_date: "2999-01-01" })).toHaveProperty("errors.visit_date"));
  it("reads a CSV, keeping good rows and explaining bad ones", () => {
    const r = parsePatientCsv('\uFEFFPatient Name,Phone,E-mail,Visit Date\n"Diaz, Ana",555-555-0101,,1/5/2026\nBob,,,1/5/2026');
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].name).toBe("Diaz, Ana");
    expect(r.problems).toEqual([{ line: 3, reason: "Add a phone number or an email." }]);
  });
  it("explains missing headings", () => expect(parsePatientCsv("a,b\n1,2").error).toContain("headings"));
  it("only accepts Google links", () => {
    expect(reviewUrlProblem(URL_)).toBeNull();
    expect(reviewUrlProblem("https://notgoogle.com/x")).not.toBeNull();
    expect(reviewUrlProblem("https://google.com.evil.io/x")).not.toBeNull();
  });
});
