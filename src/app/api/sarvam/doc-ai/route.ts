import { readScan, scanDocument } from "@/lib/server/documents";
import { elapsed, json, route } from "@/lib/server/sarvam";

export const runtime = "nodejs";
export const maxDuration = 15;

export const POST = route(async request => {
  const start = performance.now();
  const scan = await readScan(request);
  const result = await scanDocument(scan);
  return json({ ...result, language: scan.language, elapsedMs: elapsed(start) });
});
