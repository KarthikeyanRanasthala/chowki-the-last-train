import { mkdir, rename, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const { VOICES } = await tsImport("../src/lib/voices.ts", import.meta.url);
const { speechRequest, readAudio } = await tsImport("../src/lib/server/bulbul.ts", import.meta.url);
const root = new URL("../", import.meta.url);
if (!process.env.SARVAM_API_KEY) {
  try {
    process.loadEnvFile(fileURLToPath(new URL(".env.local", root)));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
const key = process.env.SARVAM_API_KEY;
if (!key) throw new Error("SARVAM_API_KEY is not configured");
await mkdir(new URL("public/audio/", root), { recursive: true });

async function synthesize(voice, clip) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
        headers: { "api-subscription-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(speechRequest(voice, clip.native)),
      });
      if (!response.ok) {
        if (response.status < 500 && response.status !== 429) {
          throw Object.assign(new Error(`HTTP ${response.status}`), { permanent: true });
        }
        throw new Error(`HTTP ${response.status}`);
      }
      return Buffer.from(readAudio(await response.json()), "base64");
    } catch (error) {
      if (attempt === 3 || error.permanent) throw error;
      await pause(1000 * attempt);
    }
  }
}

for (const voice of VOICES) {
  for (const clip of [voice.opening, voice.stall]) {
    try {
      const bytes = await synthesize(voice, clip);
      const path = fileURLToPath(new URL(`public${clip.audio}`, root));
      await writeFile(path + ".tmp", bytes);
      await rename(path + ".tmp", path);
      console.log(voice.language, clip.audio, bytes.length, "bytes");
    } catch (error) {
      console.error(voice.language, clip.audio, error.cause?.code ?? error.message);
      process.exitCode = 1;
      if (error.permanent) process.exit(1);
    }
  }
}
