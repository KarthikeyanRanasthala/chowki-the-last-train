import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { getCase, type Language } from "../cases";
import { ApiError, caseId, checkFile, configured, language, PRODUCTS, readForm, readJson, sarvam, sarvamJson } from "./sarvam";

const maxFileBytes = 8 * 1024 * 1024;
const pollMs = 1200;
const deadlineMs = 12000;
const maxCacheEntries = 40;
const ttl = 60 * 60 * 1000;

type Scan = { file: Blob; language: Language; fallback: string };
type Result = { jobId: string | null; markdown: string; mode: "live" | "cached" | "fallback" };
const cache = new Map<string, { result: Result; expires: number }>();
const pending = new Map<string, Promise<Result>>();

const requestSchema = z.object({ caseId: caseId.optional(), language: language.optional() });
const jobSchema = z.object({ job_id: z.string().regex(/^[\w-]{1,160}$/) });
const statusSchema = z.object({ status: z.string() });

export async function readScan(request: Request): Promise<Scan> {
  const multipart = request.headers.get("content-type")?.includes("multipart/form-data");
  const form = multipart ? await readForm(request, maxFileBytes) : null;
  const options = requestSchema.parse(form ? Object.fromEntries(form) : await readJson(request));
  const courier = options.caseId ? getCase(options.caseId) : null;
  const permit = courier?.documents[0];
  const fallback = permit
    ? [`# ${permit.title.native}`, ...permit.fields.map(field => `- ${field.label.native}: ${field.value.native}`)].join("\n")
    : "";

  if (form?.has("file")) {
    const file = checkFile(form.get("file"), maxFileBytes);
    const head = Buffer.from(await file.slice(0, 8).arrayBuffer());
    const png = file.type === "image/png" && head.toString("hex") === "89504e470d0a1a0a";
    const pdf = file.type === "application/pdf" && head.toString("ascii", 0, 5) === "%PDF-";
    if (!png && !pdf) throw new ApiError(415, "Expected a PNG or PDF");
    return { file, language: options.language ?? courier?.language ?? "hi-IN", fallback };
  }
  if (!courier) throw new ApiError(400, "A file or caseId is required");
  const bytes = await readFile(join(process.cwd(), "public", "permits", `case-${courier.id}.png`));
  return { file: new Blob([new Uint8Array(bytes)], { type: "image/png" }), language: courier.language, fallback };
}

async function readMarkdown(path: string, remaining: number) {
  const output = await sarvam(path + "/results?format=md", undefined, remaining);
  const bytes = new Uint8Array(await output.arrayBuffer());
  if (bytes.length > maxFileBytes) throw new Error("Document output too large");
  let budget = 512 * 1024;
  const markdown = unzipSync(bytes, {
    filter: entry => {
      if (!entry.name.toLowerCase().endsWith(".md")) return false;
      budget -= entry.originalSize;
      if (budget < 0) throw new Error("Markdown too large");
      return true;
    },
  });
  const content = Object.values(markdown).map(file => strFromU8(file)).join("\n\n").trim();
  if (!content) throw new Error("Missing Markdown");
  return content;
}

async function parse({ file, language }: Scan): Promise<Result> {
  let jobId: string | null = null;
  const deadline = performance.now() + deadlineMs;
  const remaining = () => {
    const ms = deadline - performance.now();
    if (ms < 1) throw new Error("Scan timed out");
    return ms;
  };
  try {
    const body = new FormData();
    body.set("file", file, file.type === "image/png" ? "permit.png" : "permit.pdf");
    body.set("language", language);
    body.set("output_format", "md");
    const job = await sarvamJson("/" + PRODUCTS.document, body, remaining(), jobSchema);
    jobId = job.job_id;
    const path = `/doc-ai/v1/job/${jobId}`;
    while (remaining() > pollMs) {
      await sleep(pollMs);
      const { status } = await sarvamJson(path + "/status", undefined, remaining(), statusSchema);
      if (status === "completed" || status === "partially_completed") {
        return { mode: "live", jobId, markdown: await readMarkdown(path, remaining()) };
      }
      if (["failed", "rejected", "cancelled"].includes(status)) break;
    }
  } catch {
    // Only the caller's own case data may supply a fallback. No provider errors or signed URLs escape.
  }
  return { mode: "fallback", jobId, markdown: "" };
}

export async function scanDocument(scan: Scan): Promise<Result> {
  const hash = createHash("sha256").update(scan.language).update(new Uint8Array(await scan.file.arrayBuffer())).digest("hex");
  const saved = cache.get(hash);
  if (saved && saved.expires > Date.now()) return { ...saved.result, mode: "cached" };
  cache.delete(hash);
  if (!configured()) return { mode: "fallback", jobId: null, markdown: scan.fallback };

  // Coalesce simultaneous scans. Only successful OCR is cached, never an authored substitute.
  let work = pending.get(hash);
  if (!work) {
    work = parse(scan).then(result => {
      if (result.mode === "live") {
        if (cache.size >= maxCacheEntries) cache.delete(cache.keys().next().value!);
        cache.set(hash, { result, expires: Date.now() + ttl });
      }
      return result;
    }).finally(() => pending.delete(hash));
    pending.set(hash, work);
  }
  const result = await work;
  return result.mode === "fallback" ? { ...result, markdown: scan.fallback } : result;
}
