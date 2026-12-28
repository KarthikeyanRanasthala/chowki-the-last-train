import { z } from "zod";
import { ApiError, checkFile, elapsed, json, PRODUCTS, readForm, route, sarvamJson } from "@/lib/server/sarvam";

const maxBytes = 10 * 1024 * 1024;
const output = z.object({ transcript: z.string(), language_code: z.string().nullable() });

export const POST = route(async request => {
  const start = performance.now();
  const data = await readForm(request, maxBytes);
  const file = checkFile(data.get("file"), maxBytes);
  if (!/^(audio\/(webm|ogg|wav|x-wav|mp4|m4a|x-m4a|mpeg|mp3|aac|flac)|video\/webm)(;|$)/i.test(file.type)) {
    throw new ApiError(415, "Expected a supported audio file");
  }
  const language = z.string().regex(/^(unknown|[a-z]{2}-IN)$/).parse(data.get("language_code") ?? "unknown");
  const mode = z.enum(["transcribe", "codemix"]).parse(data.get("mode") ?? "transcribe");
  const form = new FormData();
  form.set("file", file);
  form.set("model", PRODUCTS.stt);
  form.set("language_code", language);
  form.set("mode", mode);
  const result = await sarvamJson("/speech-to-text", form, 12000, output);
  return json({ mode: "live", ...result, elapsedMs: elapsed(start) });
});
