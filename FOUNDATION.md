# CHOWKI · The Last Train

This phase supplies a Next.js 15 App Router project with TypeScript, Tailwind CSS 4, and a static title screen. The interactive desk can use the contracts below. Fonts are self-hosted Google Fonts via Fontsource. The theme exposes `font-sans`, `font-typewriter`, `font-mono`, and `font-indic`.

## Run locally

Use Node 22.13 or newer. Run `npm ci` on a fresh checkout, then `npm run dev`. The server and audio renderer read `SARVAM_API_KEY` from the environment or the existing ignored local environment file. Run `npm run typecheck`, `npm test`, and `npm run build` to verify the project. The automated tests use local fixtures and mocked services. The audio renderer makes ten paid synthesis calls on a successful run.

## Desk integration

1. Initialize with `useReducer(gameReducer, undefined, createInitialState)`. Dispatch `START` when the player accepts the shift. Send whole elapsed seconds via `{ type: "TICK", seconds }`, including any elapsed time after tab suspension. Display `shiftClock(state.secondsRemaining)`.
2. Read `CASES[state.caseIndex]`. Case IDs run from 1 to 5. Each document provides a title and fields with bilingual labels and values. Render `native` first and `english` when decoded. Use the document's own language for the Tamil register in the Marathi case. Keep verdicts, pressure points, contradictions, debriefs, and chip metadata out of the active desk display.
3. Send `INSPECT` or `DECODE` with `caseId` and `documentId`. Decoding also marks the document inspected. Use `PIN` with `caseId` and `fieldId` to toggle a pin. A third pin replaces the oldest. `CLEAR_PINS` takes `caseId`.
4. Preload `opening.audio` and `stall.audio` before their cues. Start playback from a user gesture. Local files avoid synthesis time, though loading and decoding still take time. Stop the stall before playing a reply.
5. For a free-form question or a chip's `question`, generate a unique `requestId`, dispatch `ASK` with `caseId` and `requestId`, and call the interrogation route. Dispatch `ANSWER` with the same IDs and the returned `prism`. A failed HTTP request can use `CANCEL_QUESTION` to refund the turn. A successful authored fallback counts as a question. Only one question can be pending. Ignore late audio as well as late text when the case changes.
6. Dispatch `VERDICT` with `caseId` and `verdict` set to `CLEAR` or `HOLD`. Read the last history row for feedback. Both completing the fifth case and reaching midnight set `status` to `finished` and populate `summary`. Use `RESET` for a fresh pre-shift state.

Correct stamps earn 100 points. A correctly held case with either authorized pair earns 50 more, once. A linked hold on case 5 also earns 250. Wrongful holds cost 150 and incorrect clearances cost 200. Completing all five awards one point per second left, once. At timeout, unstamped cases are counted separately as unresolved. Nerve never decides a verdict.

## Sarvam routes

All endpoints are under `/api/sarvam/`. POST bodies are JSON unless stated otherwise. The routes keep provider credentials server-side. The prototype does not include public deployment authentication or quotas.

| Route | Request | Result |
| --- | --- | --- |
| GET `health` | None | `configured` and product names. This checks configuration only. |
| POST `interrogate` | `{ caseId, question }` | `prism`, `nativeReply`, `englishCaption`, `expression`, base64 WAV `audio` or null, stage modes and `latencyMs`. The raw off-topic probability is `prism.noul`. The reducer receives the thresholded `offTopic` flag and rounds specificity. |
| POST `tts` | `{ caseId, text }` | `audio` as base64 WAV, `language`, `speaker`, `elapsedMs`. A matching `target_language_code` or `speaker` also identifies the voice. |
| POST `stt` | Multipart `file` up to 10 MiB. Optional `language_code` and `mode` default to `unknown` and `transcribe`. | `transcript`, `language_code`, `elapsedMs`. |
| POST `translate` | `{ input, source_language_code }` | `translated_text` in Indian English and `elapsedMs`. |
| POST `doc-ai` | `{ caseId }` or multipart `file` (PNG or PDF up to 8 MiB), optional `caseId` and `language`. A standalone upload defaults to Hindi. | `mode`, `jobId`, `elapsedMs`, `markdown`, `language`. Render as untrusted text or sanitize any embedded HTML. |

Only Prism receives the player's raw question. Conversations gets the matched witness line and specificity. It can vary pauses, interjections and expression while the native factual wording and caption are checked against the authorized line. Invalid output or a 4.5-second generation timeout selects the authored line. An unavailable speech service leaves the text playable with captions.

Document AI submits an actual file, polls at 1.2-second intervals within a 12-second budget and reads the Markdown ZIP. Successful results are cached by language and file hash for up to an hour in one server process, capped at 40 entries. Concurrent requests share work. Fallback returns native permit text when a case ID was supplied and an empty string otherwise. OCR has no role in deciding contradictions.

## File inventory

| Area | Files added |
| --- | --- |
| Project | [.gitignore](.gitignore), [package.json](package.json), [package-lock.json](package-lock.json), [tsconfig.json](tsconfig.json), [next-env.d.ts](next-env.d.ts), [next.config.ts](next.config.ts), [postcss.config.mjs](postcss.config.mjs), [FOUNDATION.md](FOUNDATION.md) |
| App | [layout.tsx](src/app/layout.tsx), [globals.css](src/app/globals.css), [page.tsx](src/app/page.tsx) |
| Data and rules | [cases.ts](src/lib/cases.ts), [voices.ts](src/lib/voices.ts), [gameReducer.ts](src/lib/gameReducer.ts) |
| Server modules | [sarvam.ts](src/lib/server/sarvam.ts), [bulbul.ts](src/lib/server/bulbul.ts), [interrogation.ts](src/lib/server/interrogation.ts), [documents.ts](src/lib/server/documents.ts) |
| Handlers | [health](src/app/api/sarvam/health/route.ts), [interrogate](src/app/api/sarvam/interrogate/route.ts), [tts](src/app/api/sarvam/tts/route.ts), [stt](src/app/api/sarvam/stt/route.ts), [translate](src/app/api/sarvam/translate/route.ts), [doc-ai](src/app/api/sarvam/doc-ai/route.ts) |
| Generators | [prerender-audio.mjs](scripts/prerender-audio.mjs), [prerender-permits.ts](scripts/prerender-permits.ts) |
| Tests | [game.test.ts](tests/game.test.ts), [routes.test.ts](tests/routes.test.ts) |

### Generated assets

Run `npm run prerender:permits` after editing permit fields. Run `npm run prerender:audio` after editing the voice cues. All ten original Bulbul v4 Flash recordings were verified as 22,050 Hz mono 16-bit PCM WAV files.

| Courier | Opening | Stall | Flattened permit |
| --- | --- | --- | --- |
| Ramesh Tiwari | [5.60 s](public/audio/case-1-opening.wav) | [4.16 s](public/audio/case-1-stall.wav) | [Hindi](public/permits/case-1.png) |
| Senthil Murugan | [5.84 s](public/audio/case-2-opening.wav) | [1.76 s](public/audio/case-2-stall.wav) | [Tamil](public/permits/case-2.png) |
| Bimal Sen | [5.20 s](public/audio/case-3-opening.wav) | [2.08 s](public/audio/case-3-stall.wav) | [Bengali](public/permits/case-3.png) |
| Kavya Rao | [7.28 s](public/audio/case-4-opening.wav) | [2.16 s](public/audio/case-4-stall.wav) | [Kannada](public/permits/case-4.png) |
| Nilesh Deshmukh | [6.96 s](public/audio/case-5-opening.wav) | [2.56 s](public/audio/case-5-stall.wav) | [Marathi](public/permits/case-5.png) |

Local dependency and build outputs are ignored under `node_modules/`, `.next/`, and `tsconfig.tsbuildinfo`.
