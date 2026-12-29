import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { CASES } from "../src/lib/cases";
import { validateDialogue } from "../src/lib/server/interrogation";
import { readAudio, sanitizeForSpeech, speechRequest } from "../src/lib/server/bulbul";
import { POST as interrogate } from "../src/app/api/sarvam/interrogate/route";
import { POST as scan } from "../src/app/api/sarvam/doc-ai/route";
import { GET as health } from "../src/app/api/sarvam/health/route";
import { POST as stt } from "../src/app/api/sarvam/stt/route";
import { POST as tts } from "../src/app/api/sarvam/tts/route";
import { POST as translate } from "../src/app/api/sarvam/translate/route";

const mockKey = "local-test-marker";
process.env.SARVAM_API_KEY = mockKey;

function request(input: object) {
  return new Request("http://localhost/", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

test("all five baked opening clips have valid WAV headers and all authored replies pass the language checks", () => {
  for (const courier of CASES) {
    const audio = readFileSync("public" + courier.opening.audio).toString("base64");
    assert.equal(readAudio({ audios: [audio] }), audio);
    for (const reply of Object.values(courier.replies)) {
      assert.deepEqual(validateDialogue(JSON.stringify(reply), courier.language, reply), reply);
    }
  }
});

test("wrong language, invented claims, long replies and malformed JSON are rejected", () => {
  const reply = CASES[0].replies.CARGO;
  for (const changes of [
    { nativeReply: "Hello" }, { nativeReply: "सोना है।" }, { nativeReply: "जी ".repeat(23) },
    { expression: "happy" }, { englishCaption: "There is gold inside." }, { truth: "HOLD" },
  ]) {
    assert.throws(() => validateDialogue(JSON.stringify({ ...reply, ...changes }), "hi-IN", reply));
  }
  assert.throws(() => validateDialogue("not JSON", "hi-IN", reply));
});

test("TTS requests strip ellipses and dashes so Bulbul never reads punctuation aloud", () => {
  assert.equal(sanitizeForSpeech("जी… एक पल... ज़रा — याद करने दीजिए।"), "जी, एक पल, ज़रा, याद करने दीजिए।");
  assert.deepEqual(speechRequest(CASES[0], "जी… रुकिए।").inputs, ["जी, रुकिए।"]);
});

test("health only reports configuration and invalid requests fail before upstream calls", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected fetch"); });
  const details = await health().text();
  assert.ok(!details.includes(mockKey));
  assert.equal(JSON.parse(details).configured, true);
  assert.equal((await interrogate(request({ caseId: 6, question: "wrong case" }))).status, 400);
  assert.equal((await tts(request({ caseId: 1, text: "hello", speaker: CASES[1].speaker }))).status, 400);
  assert.equal((await stt(request({}))).status, 415);
  assert.equal((await translate(request({ input: "", source_language_code: "hi-IN" }))).status, 400);
  assert.equal((await scan(request({}))).status, 400);
  assert.equal(fetch.mock.callCount(), 0);
});

test("Prism is called first, only approved topic facts reach Conversations, malformed replies use authored speech", async t => {
  const courier = CASES[1];
  const topic = "ORIGIN";
  const calls: { path: string; body: string; authenticated: boolean }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push({ path, body: String(init.body), authenticated: new Headers(init.headers).get("api-subscription-key") === mockKey });
    if (path === "/v2/systemone") return Response.json({
      answers: {
        topic: { choice: topic, confidence: 0.88, probabilities: { CARGO: 0, DATE: 0, SEAL: 0, PERSONAL: 0, OTHER: 0, PERMIT: 0, ORIGIN: 1 } },
        specificity: { score: 3.71 }, off_topic: { noul: 0.03 },
      },
    });
    if (path === "/v2/chat/completions") return Response.json({ choices: [{ message: { content: "{oops" } }] });
    return Response.json({ audios: [readFileSync("public" + courier.opening.audio).toString("base64")] });
  });
  const response = await interrogate(request({ caseId: 2, question: "private user input" }));
  const data = await response.json();
  assert.equal(data.prism.specificity, 3.71);
  assert.equal(data.replyMode, "fallback");
  assert.equal(data.audioMode, "live");
  assert.equal(data.nativeReply, courier.replies.ORIGIN.nativeReply);
  assert.deepEqual(calls.map(call => call.path), ["/v2/systemone", "/v2/chat/completions", "/text-to-speech"]);
  assert.ok(calls.every(call => call.authenticated));
  assert.ok(calls[1].body.includes(courier.replies.ORIGIN.nativeReply));
  assert.ok(!calls[1].body.includes("private user input"));
  assert.ok(!calls[1].body.includes(courier.replies.DATE.nativeReply));
  assert.deepEqual(JSON.parse(calls[2].body).inputs, [courier.replies.ORIGIN.nativeReply]);
});

test("timeouts return the selected chip's authored response without invented probabilities or audio", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new DOMException("timeout", "TimeoutError"); });
  const courier = CASES[3];
  const data = await (await interrogate(request({ caseId: 4, question: courier.chips[1].question }))).json();
  assert.equal(data.mode, "fallback");
  assert.equal(data.prism.topic, "PERSONAL");
  assert.equal(data.prism.probabilities, null);
  assert.equal(data.nativeReply, courier.replies.PERSONAL.nativeReply);
  assert.equal(data.audio, null);
});

test("failed OCR is retryable, simultaneous scans share a job and a PNG upload reuses the successful cached result", async t => {
  let fail = true;
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname, search } = new URL(url);
    paths.push(pathname + search);
    if (fail) return new Response(null, { status: 503 });
    if (pathname.endsWith("/parse")) return Response.json({ job_id: "test-job" });
    if (pathname.endsWith("/status")) return Response.json({ status: "completed" });
    return new Response(new Uint8Array(zipSync({ "permit.png/permit.md": strToU8("# scan") })));
  });
  const submit = async () => (await scan(request({ caseId: 3 }))).json();
  const fallback = await submit();
  assert.equal(fallback.mode, "fallback");
  assert.ok(fallback.markdown.includes("#NP-431"));
  fail = false;
  const [a, b] = await Promise.all([submit(), submit()]);
  assert.equal(a.mode, "live");
  assert.equal(a.markdown, "# scan");
  assert.equal(a.jobId, b.jobId);
  const form = new FormData();
  form.set("language", "bn-IN");
  form.set("file", new Blob([new Uint8Array(readFileSync("public/permits/case-3.png"))], { type: "image/png" }), "test.png");
  const cached = await (await scan(new Request("http://localhost/", { method: "POST", body: form }))).json();
  assert.equal(cached.mode, "cached");
  assert.equal(cached.jobId, a.jobId);
  assert.equal(paths.length, 4);
  assert.equal(paths[3], "/doc-ai/v1/job/test-job/results?format=md");
});
