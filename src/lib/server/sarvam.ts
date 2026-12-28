import "server-only";
import { z } from "zod";
import { LANGUAGES, type CaseId, type Voice } from "../voices";
import { readAudio, speechRequest, TTS_MODEL } from "./bulbul";

export const PRODUCTS = {
  prism: "sarvam-prism",
  conversations: "sarvam-105b-conversations",
  tts: TTS_MODEL,
  stt: "saaras:v4",
  translate: "mayura:v1",
  document: "doc-ai/v1/job/parse",
} as const;

export const caseId = z.union([z.number(), z.string().regex(/^[1-5]$/).transform(Number)])
  .pipe(z.int().min(1).max(5)).transform(value => value as CaseId);
export const language = z.enum(LANGUAGES);
export const elapsed = (start: number) => Math.round(performance.now() - start);

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function configured() {
  return Boolean(process.env.SARVAM_API_KEY?.trim());
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function route(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await handler(request);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      if (error instanceof z.ZodError) return json({ error: "Invalid request fields" }, 400);
      if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) {
        return json({ error: "Sarvam request timed out" }, 504);
      }
      return json({ error: "Sarvam service unavailable" }, 502);
    }
  };
}

export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new ApiError(415, "Expected JSON");
  if (Number(request.headers.get("content-length")) > 16384) throw new ApiError(413, "Request too large");
  const body = await request.text();
  if (body.length > 16384) throw new ApiError(413, "Request too large");
  try {
    return JSON.parse(body);
  } catch {
    throw new ApiError(400, "Invalid JSON");
  }
}

export async function readForm(request: Request, maxBytes: number) {
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) throw new ApiError(415, "Expected multipart form data");
  if (Number(request.headers.get("content-length")) > maxBytes + 65536) throw new ApiError(413, "Upload too large");
  try {
    return await request.formData();
  } catch {
    throw new ApiError(400, "Invalid form data");
  }
}

export function checkFile(value: FormDataEntryValue | null, maxBytes: number): File {
  if (!(value instanceof File) || !value.size) throw new ApiError(400, "A nonempty file is required");
  if (value.size > maxBytes) throw new ApiError(413, "Upload too large");
  return value;
}

// Only fixed Sarvam paths reach this helper. Never forward credentials to a redirect or a result URL.
export async function sarvam(path: string, body: FormData | object | undefined, timeoutMs: number) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new ApiError(503, "Sarvam is not configured");
  const headers = new Headers({ "api-subscription-key": key });
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch("https://api.sarvam.ai" + path, {
    method: body ? "POST" : "GET", headers, cache: "no-store", redirect: "error",
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(1, Math.floor(timeoutMs))),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(response.status === 429 ? 429 : 502, "Sarvam request failed");
  }
  return response;
}

export async function sarvamJson<T>(path: string, body: FormData | object | undefined, timeoutMs: number, schema: z.ZodType<T>): Promise<T> {
  const response = await sarvam(path, body, timeoutMs);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw new ApiError(502, "Invalid Sarvam response");
  return parsed.data;
}

export async function speak(voice: Voice, text: string) {
  const response = await sarvam("/text-to-speech", speechRequest(voice, text), 6500);
  return readAudio(await response.json());
}
