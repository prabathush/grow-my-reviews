// Checks the AI writer against a fake Claude server: what we send, and what we do with bad answers.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let answers: (string | number)[] = [];
let requests: { model: string; messages: { content: string }[] }[] = [];
const server = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  requests.push(JSON.parse(body));
  const next = answers.shift() ?? 500;
  res.setHeader("content-type", "application/json");
  if (typeof next === "number") return res.writeHead(next).end(JSON.stringify({ type: "error", error: { type: "x", message: "x" } }));
  res.end(JSON.stringify({
    id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn", stop_sequence: null,
    content: [{ type: "text", text: JSON.stringify({ message: next }) }], usage: { input_tokens: 1, output_tokens: 1 },
  }));
});
const input = { patientName: "Maria Alvarez", practice: "Crown Dental", tone: "friendly", kind: "first", channel: "sms", seed: 1 } as const;
const GOOD = "Hi Maria, thanks for coming in to Crown Dental. Would you share a few honest words about your visit?";
const write = async () => (await import("../src/lib/ai")).writeMessage(input);

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
beforeEach(() => { requests = []; vi.stubEnv("ANTHROPIC_API_KEY", "test"); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterAll(() => { server.close(); vi.unstubAllEnvs(); });

it("returns a good answer as AI, even when the practice name contains a treatment word", async () => {
  answers = [GOOD];
  expect(await write()).toEqual({ text: GOOD, source: "ai" });
});
it("sends the first name only", async () => {
  answers = [GOOD];
  await write();
  expect(requests[0].messages[0].content).toContain("Maria");
  expect(JSON.stringify(requests[0])).not.toContain("Alvarez");
});
it("asks again when an answer breaks a rule", async () => {
  answers = ["Hi Maria, leave Crown Dental a 5-star review for a gift card!", GOOD];
  expect((await write()).source).toBe("ai");
  expect(requests[1].messages[0].content).toContain("rejected");
});
it("falls back to a labelled stand-in after two bad answers", async () => {
  answers = ["Get 10% off at Crown Dental", "Get 10% off at Crown Dental"];
  expect((await write()).source).toBe("stand_in");
});
it("falls back when the key is refused, or missing", async () => {
  answers = [401];
  expect((await write()).source).toBe("stand_in");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  requests = [];
  expect((await write()).source).toBe("stand_in");
  expect(requests).toHaveLength(0);
});
