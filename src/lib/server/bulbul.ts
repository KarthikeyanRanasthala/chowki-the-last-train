import type { Voice } from "../voices";

export const TTS_MODEL = "bulbul:v4-flash";

// Bulbul v4 Flash can verbalize Unicode ellipses ("…") literally as "ellipsis".
export function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[\u2026…]+/g, ", ")
    .replace(/\.{2,}/g, ", ")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/\s+([,।?!.])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function speechRequest(voice: Voice, text: string) {
  return {
    inputs: [sanitizeForSpeech(text)],
    target_language_code: voice.language,
    speaker: voice.speaker,
    model: TTS_MODEL,
  };
}

export function readAudio(result: unknown): string {
  const audio = (result as { audios?: unknown[] } | null)?.audios?.[0];
  if (typeof audio !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
    throw new Error("Expected base64 audio");
  }
  const bytes = Buffer.from(audio, "base64");
  if (bytes.length <= 44 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Expected a WAV file");
  }
  return audio;
}
