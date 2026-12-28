import { z } from "zod";
import { getCase } from "@/lib/cases";
import { caseId, elapsed, json, readJson, route, speak } from "@/lib/server/sarvam";
import { classify, converse, localClassification } from "@/lib/server/interrogation";

export const maxDuration = 20;
const input = z.object({ caseId, question: z.string().trim().min(1).max(500) });

export const POST = route(async request => {
  const start = performance.now();
  const data = input.parse(await readJson(request));
  const courier = getCase(data.caseId);
  const prismStart = performance.now();
  const prism = await classify(data.question).catch(() => localClassification(courier, data.question));
  const prismMs = elapsed(prismStart);
  const authorized = courier.replies[prism.offTopic ? "OTHER" : prism.topic];

  const replyStart = performance.now();
  const generated = await converse(courier, prism, authorized).catch(() => null);
  const reply = generated ?? authorized;
  const conversationMs = elapsed(replyStart);
  const speechStart = performance.now();
  const audio = await speak(courier, reply.nativeReply).catch(() => null);
  const ttsMs = elapsed(speechStart);
  return json({
    caseId: courier.id, language: courier.language, speaker: courier.speaker,
    mode: generated && audio && prism.mode === "live" ? "live" : "fallback",
    prism, ...reply, audio,
    replyMode: generated ? "live" : "fallback",
    audioMode: audio ? "live" : "unavailable",
    latencyMs: { prism: prismMs, conversation: conversationMs, tts: ttsMs, total: elapsed(start) },
  });
});
