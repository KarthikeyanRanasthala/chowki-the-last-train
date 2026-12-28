import type { Voice } from "../voices";

export const TTS_MODEL = "bulbul:v4-flash";

export function speechRequest(voice: Voice, text: string) {
  return {
    inputs: [text],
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
