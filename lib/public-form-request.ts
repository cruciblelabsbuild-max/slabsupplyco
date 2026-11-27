import { checkoutOrigin } from "./billing-config";

export class FormRequestError extends Error {
  constructor(public status: number) { super("Invalid form request."); }
}

// Content-Length is optional and untrusted. Bound the bytes actually received,
// including chunked requests, before parsing or retaining a submitted document.
export async function publicFormBody(request: Request, limit: number): Promise<Record<string, unknown>> {
  if (!checkoutOrigin(request.headers.get("origin"))) throw new FormRequestError(403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new FormRequestError(415);
  if (Number(request.headers.get("content-length") || 0) > limit) throw new FormRequestError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new FormRequestError(400);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw new FormRequestError(413);
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new FormRequestError(400);
    return body as Record<string, unknown>;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error instanceof FormRequestError ? error : new FormRequestError(400);
  } finally { reader.releaseLock(); }
}
