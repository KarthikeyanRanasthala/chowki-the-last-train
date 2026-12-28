import { z } from "zod";
import { VOICES } from "@/lib/voices";
import { ApiError, caseId, elapsed, json, language, readJson, route, speak } from "@/lib/server/sarvam";

const input = z.object({
  caseId: caseId.optional(),
  target_language_code: language.optional(),
  speaker: z.string().optional(),
  text: z.string().trim().min(1).max(500),
});

export const POST = route(async request => {
  const start = performance.now();
  const data = input.parse(await readJson(request));
  const courier = VOICES.find(voice =>
    (data.caseId === undefined || voice.id === data.caseId) &&
    (!data.target_language_code || data.target_language_code === voice.language) &&
    (data.speaker === undefined || data.speaker === voice.speaker)
  );
  if (!courier || !(data.caseId || data.target_language_code || data.speaker)) {
    throw new ApiError(400, "Specify a valid courier or matching language and speaker");
  }
  const audio = await speak(courier, data.text);
  return json({ mode: "live", audio, language: courier.language, speaker: courier.speaker, elapsedMs: elapsed(start) });
});
