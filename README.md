# CHOWKI: The Last Train

**Five couriers. Five Indian languages. One stolen temple bell.**

![CHOWKI title screen at rain-soaked Nandipur Junction](docs/screenshots/title-screen.png)

It’s 23:54 on 31 December. You have six minutes to inspect the freight at Nandipur Junction before the Last Express leaves Platform 4. Someone is moving a stolen temple bell through your checkpost. One very nervous courier has an entirely different secret.

## The game in ten seconds

Flip **Decode** on two papers. If the cities disagree, pin both names and ask the courier where the crate was loaded. Watch the needle jump, listen to the answer, then reach for the stamp.

![A Tamil-speaking courier reacts as the officer connects two conflicting origins with red thread](docs/screenshots/desk-interrogation.png)

1. **Inspect.** Drag the permit under the lamp or tap the lamp to see the original beside the OCR ledger. Compare it with the dispatch slip, telegram or memo.
2. **Interrogate.** Ask up to three questions per courier. Speak, type or pick a radio key. You can edit the transcript before sending it.
3. **Rule.** Stamp **CLEAR · जाने दो** on genuine freight or **HOLD · रोको** on a forgery. Nerves can point you toward a question. Only a contradiction in the paperwork earns proof.
4. **Read the midnight extra.** Your last ruling changes the front page of *The Nandipur Chronicle*. Download the 1200 × 1520 PNG with your rank, case record and live service timings.

The five cases follow Ramesh (Hindi), Senthil (Tamil), Bimal (Bengali), Kavya (Kannada) and Nilesh (Marathi). **No microphone or audio is required.** Native-script dialogue, English captions, verified field translations and three suggested questions per case keep every clue accessible.

**Desktop controls** · Hold `Space` to talk, release to transcribe. Press `1` / `2` / `3` to ask, `R` to replay, `L` to toggle the log, `C` to clear or `H` to hold. Shortcuts pause while typing or reading a dialog.

**Quick demo** · Open **Info → Judge fast-forward / Jump case → 02**. Decode both papers, compare the origins and press `1`. Open the lamp to inspect the Tamil permit. Jumping leaves skipped cases unresolved and the clock keeps running.

## Six Sarvam products at one desk

These are server-side measurements from the shift shown below. The speech test used the bundled Tamil opening through the intercom. The other timings come from a live question, two translations and five distinct permit scans.

| Physical desk gadget | Sarvam product | Model or endpoint | What the player gets | Mean live latency | Calls |
| --- | --- | --- | --- | ---: | ---: |
| Push-to-talk microphone | Saaras | `saaras:v4` | Editable speech transcript | 728 ms | 1 |
| Nerve and topic meter | Prism | `sarvam-prism` | Topic, confidence, specificity and off-topic signal | 128 ms | 1 |
| Courier window | Conversations | `sarvam-105b-conversations` | Native-language performance and facial reaction | 197 ms | 1 |
| Intercom speaker | Bulbul | `bulbul:v4-flash` | Voiced reply in the courier’s own voice | 799 ms | 1 |
| Decode switch | Mayura | `mayura:v1` | Full English translation alongside verified fields | 1,175 ms | 2 |
| Inspection lamp | Vision / Document AI | `doc-ai/v1/job/parse` | Permit image, extracted ledger and raw Markdown | 1,959 ms | 5 |

The Tamil interrogation took **1,126 ms** from question to synthesized reply on the server. The Tamil OCR job took **1,903 ms**. Its repeat returned in **2 ms** and was marked **cached**. The activity panel excludes cache hits, local answers, unavailable services and pre-rendered clips from live means. Timings vary by shift.

![The lamp drawer compares the original Tamil permit with the live Vision OCR ledger](docs/screenshots/vision-ocr-ledger.png)

## How the case stays fair

The [case files](src/lib/cases.ts) set the facts, the allowed witness lines and the valid evidence pairs. The [game reducer](src/lib/gameReducer.ts) handles time, questions, pins and scoring. Generated dialogue can change a courier’s delivery without changing the evidence.

```text
Mic -> Saaras -> editable text --+
Typed question or radio key -----+--> Ask
                                       |
              +------------------------+--------------------+
              v                                             v
    Browser plays cached                     /api/sarvam/interrogate
    Bulbul stall clip                        Prism -> topic + specificity
    while the courier thinks                            |
                                             Case file -> authorized line
                                                        |
                                             105B Conversations
                                                        |
                                             Validate words + caption
                                                        |
    Voice + captions <----------------------- Live Bulbul synthesis

Lamp -> permit PNG + language -> cache hit or live Vision job -> OCR ledger
Decode switch -> verified fields + optional Mayura translation

Case files (ground truth) + pins + stamp + clock
                    |
                    v
          Deterministic reducer -> case log -> midnight newspaper + PNG
```

- [Interrogation](src/lib/server/interrogation.ts) sends the question to Prism. Conversations gets the authorized line and pressure cues. If validation fails, the authored line plays. If synthesis fails, the captions remain.
- [Document AI](src/lib/server/documents.ts) starts scanning when a courier arrives. Identical requests share a job. Only successful OCR enters the per-process cache, for up to one hour and 40 entries. A failed scan shows labeled local permit text and can be retried.
- A correct ruling earns **100** points, proven evidence adds **50**, and linking the conspiracy adds **250**. A wrongful hold costs **150**, a missed fraud costs **200**, and completing all five checks earns one point per second left.

<details>
<summary>Open the midnight edition · ending spoilers</summary>

![The Nandipur Chronicle, five verdicts, the officer rank and all six measured Sarvam timings](docs/screenshots/finale-dossier.png)

</details>

## Run locally

Use Node.js **22.13 or newer** and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Without a key, local topic rules, authored answers, bundled voices, translations and permit text keep all five cases playable.

For live services, set `SARVAM_API_KEY` in the server environment or in an ignored `.env.local` at the repository root, then restart Next.js.

```dotenv
SARVAM_API_KEY=your_sarvam_key_here
```

Keep the key **server-side only**. Never use a `NEXT_PUBLIC_` prefix. [The health route](http://localhost:3000/api/sarvam/health) reports configuration and product IDs. Use **Info → Sarvam activity** to see which requests actually ran live.

### Verify and regenerate

```sh
npm run typecheck
npm test
npm run build
npm start
```

Tests use fixtures and mocked services. Stop the development server before starting the production server on the same port. The repository already includes the playable assets.

| After changing | Command | Result |
| --- | --- | --- |
| Permit fields in [cases.ts](src/lib/cases.ts) | `npm run prerender:permits` | Renders five local PNGs in `public/permits/` with the bundled fonts |
| Voice cues in [voices.ts](src/lib/voices.ts) | `npm run prerender:audio` | Writes five opening and five stall WAVs to `public/audio/`. Requires a key and makes ten billable synthesis requests on a successful run without retries |

## Deploy to Vercel

1. [Import the Git repository](https://vercel.com/docs/git) as a Next.js project. Keep the repository root and the default Next.js build and output settings. Use a [supported Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) satisfying the project minimum.
2. Add `SARVAM_API_KEY` to the project’s [environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables) for Production and any Preview environment that needs live services. Deploy again after changing it.
3. Open `/api/sarvam/health` on the deployment, start a shift and check an interrogation and a lamp scan in **Sarvam activity**. The OCR route includes the permit PNGs through [next.config.ts](next.config.ts).

The demo routes have no built-in authentication or usage quotas. Protect a shared preview or add request limits before opening a billable deployment to the public.
