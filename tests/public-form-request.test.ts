import { test } from "node:test";
import assert from "node:assert/strict";
import { FormRequestError, publicFormBody } from "../lib/public-form-request";
const request = (body: string, origin = "https://www.slabsupply.co", type = "application/json") => new Request("https://www.slabsupply.co/api/notes", { method: "POST", headers: { origin, "content-type": type }, body });
const fails = (r: Request, limit: number, status: number) => assert.rejects(publicFormBody(r, limit), (e: unknown) => e instanceof FormRequestError && e.status === status);
test("public forms require an approved origin and JSON object", async () => {
  await fails(request("{}", "https://attacker.example"), 20, 403);
  await fails(request("{}", "https://www.slabsupply.co", "text/plain"), 20, 415);
  for (const body of ["null", "[]", "broken"]) await fails(request(body), 20, 400);
  assert.deepEqual(await publicFormBody(request('{"name":"Jon"}'), 100), { name: "Jon" });
});
test("actual UTF-8 body size is bounded even without Content-Length", async () => {
  await fails(request('{"x":"ééé"}'), 12, 413);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"x":"')); controller.enqueue(new Uint8Array(100)); controller.close(); } });
  const r = new Request("https://www.slabsupply.co/api/notes", { method: "POST", headers: { origin: "https://www.slabsupply.co", "content-type": "application/json" }, body: stream, duplex: "half" } as RequestInit);
  await fails(r, 20, 413);
});
