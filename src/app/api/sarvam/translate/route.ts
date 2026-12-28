import { z } from "zod";
import { elapsed, json, language, PRODUCTS, readJson, route, sarvamJson } from "@/lib/server/sarvam";

const input = z.object({ input: z.string().trim().min(1).max(1000), source_language_code: language });
const output = z.object({ translated_text: z.string().trim().min(1) });

export const POST = route(async request => {
  const start = performance.now();
  const data = input.parse(await readJson(request));
  const result = await sarvamJson("/translate", {
    ...data, target_language_code: "en-IN", model: PRODUCTS.translate, mode: "modern-colloquial",
  }, 8000, output);
  return json({ mode: "live", ...result, elapsedMs: elapsed(start) });
});
