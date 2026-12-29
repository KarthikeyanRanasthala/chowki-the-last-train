import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { GameCase, Verdict } from "@/lib/cases";
import { post, type Answer, type Report } from "@/lib/desk";
import type { GameState } from "@/lib/gameReducer";
import type { SoundEffects } from "@/lib/soundEffects";
import { Icon } from "./Hardware";

function Dial({ value, answer }: { value: number; answer?: Answer }) {
  const prism = answer?.prism;
  return <div className="gauge">
    <h2>Nerve &amp; topic meter <span> · Sarvam Prism</span></h2>
    <div className="instrument">
      <svg role="meter" aria-label="Nerve" aria-valuemin={0} aria-valuenow={value} aria-valuemax={100} viewBox="0 0 192 119">
        <defs>
          <radialGradient id="face" cy=".8" r=".88">
            <stop stopColor="#ffedbb"/><stop offset=".8" stopColor="#dcc293"/><stop offset="1" stopColor="#907655"/>
          </radialGradient>
          <linearGradient id="glass" x1="0" x2=".6" y1="0" y2="1">
            <stop stopColor="#fff" stopOpacity=".56"/><stop offset=".7" stopColor="#fff" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <path d="M3 115V96a93 93 0 0 1 186 0v19Z" fill="url(#face)" stroke="#ad8652" strokeWidth="3"/>
        <path d="M20 81A79 79 0 0 1 172 81" fill="none" stroke="#583f27" strokeWidth="1"/>
        <path d="M136 35Q161 50 172 81" fill="none" stroke="#a73721" strokeWidth="5"/>
        {Array.from({ length: 41 }, (_, i) => {
          const angle = i * 3.5 - 70;
          return <g key={i} transform={`rotate(${angle} 96 103)`} fill="#372416">
            <path d={`M96 24v${i % 4 ? 5 : 10}`} stroke={i > 28 ? "#942b17" : "#49351f"} strokeWidth={i % 4 ? 1 : 2}/>
            {i % 8 === 0 && <text x="96" y="47" textAnchor="middle" fontSize="11" fontWeight="700" transform={`rotate(${-angle} 96 44)`}>{i * 2.5}</text>}
          </g>;
        })}
        <text x="96" y="79" fontSize="21" fontWeight="800" textAnchor="middle" fill="#503721">{value}</text>
        <path className="needle" d="M93 108L96 18L99 108Z" fill="#b72b16" style={{ transform: `rotate(${value * 1.4 - 70}deg)` }}/>
        <circle cx="96" cy="103" r="8" fill="#332519" stroke="#98764d" strokeWidth="3"/>
        <path d="M6 89A90 90 0 0 1 170 46Q107 11 6 89" fill="url(#glass)"/>
      </svg>
      <dl className="readout" aria-live="polite">
        <dt>Topic</dt><dd>{prism?.offTopic ? "OFF TOPIC" : prism?.topic ?? "—"}</dd>
        <dt>Confidence</dt><dd>{prism?.confidence == null ? "—" : Math.round(prism.confidence * 100) + "%"}</dd>
        <dt>{prism?.mode === "fallback" ? "Local rules" : "Prism"}</dt><dd>{answer ? answer.latencyMs.prism + " ms" : "— ms"}</dd>
      </dl>
    </div>
  </div>;
}

export type IntercomKeys = {
  pressSpace: () => void; releaseSpace: () => void; pressChip: (index: number) => void;
};

type Props = {
  ref: Ref<IntercomKeys>;
  courier: GameCase; state: GameState; sound: SoundEffects; answer?: Answer;
  ask: (question: string) => void; error: string; report: Report; rule: (verdict: Verdict) => void; locked: boolean;
};

type Capture = {
  abort: AbortController; recorder?: MediaRecorder; stream?: MediaStream; timer?: number; space: boolean;
};

function release(session: Capture) {
  clearTimeout(session.timer);
  if (session.recorder?.state === "recording") session.recorder.stop();
  session.stream?.getTracks().forEach(track => track.stop());
}

export function IntercomConsole({ ref, courier, state, sound, answer, ask, error, report, rule, locked }: Props) {
  const [input, setInput] = useState("");
  const [mic, setMic] = useState<"idle" | "request" | "recording" | "processing">("idle");
  const [notice, setNotice] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const capture = useRef<Capture | null>(null);
  const askRef = useRef(ask);
  askRef.current = ask;
  const waiting = !!state.pendingQuestion;
  const disabled = waiting || locked || !state.questionsRemaining;
  const busy = disabled || mic !== "idle";

  useEffect(() => () => {
    const session = capture.current;
    if (session) {
      session.abort.abort();
      release(session);
      capture.current = null;
    }
  }, [locked]);

  function stop() {
    const session = capture.current;
    if (!session || session.recorder?.state === "inactive") return;
    if (!session.recorder) {
      session.abort.abort();
      capture.current = null;
      setMic("idle");
      setNotice("Hold again after granting access, or type below.");
    } else {
      setMic("processing");
      release(session);
    }
  }

  async function record(space = false) {
    if (disabled || capture.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setNotice("Mic unavailable here. Type or use a radio key.");
      return;
    }
    const session: Capture = { abort: new AbortController(), space };
    capture.current = session;
    const signal = session.abort.signal;
    const chunks: Blob[] = [];
    sound.stopVoice();
    setNotice("");
    setMic("request");
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) return release(session);
      const recorder = session.recorder = new MediaRecorder(session.stream);
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => stop();
      recorder.onstop = async () => {
        if (signal.aborted) return;
        release(session);
        setMic("processing");
        try {
          if (!chunks.length) throw new Error("Silent");
          const data = new FormData();
          const type = (recorder.mimeType || chunks[0].type).split(";")[0];
          data.append("file", new Blob(chunks, { type }), "question." + type.split("/")[1]);
          const response = await post<{ transcript: string; elapsedMs: number }>("stt", data, signal);
          if (signal.aborted) return;
          report({ product: "stt", mode: "live", ms: response.elapsedMs });
          const transcript = response.transcript.trim().slice(0, 500);
          if (!transcript) throw new Error("Silent");
          setMic("idle");
          capture.current = null;
          setInput("");
          setNotice(`Asked: "${transcript}"`);
          sound.toggle();
          askRef.current(transcript);
        } catch {
          if (!signal.aborted) {
            setNotice("No transcript. Try again, type or use a radio key.");
            setMic("idle");
            capture.current = null;
          }
        }
      };
      recorder.start();
      setMic("recording");
      session.timer = window.setTimeout(stop, 20000);
    } catch {
      if (signal.aborted) return;
      release(session);
      capture.current = null;
      setMic("idle");
      setNotice("Mic blocked or unavailable. Type or use a radio key.");
    }
  }

  function send(question: string) {
    if (busy || !question.trim()) return;
    sound.toggle();
    setNotice("");
    setInput("");
    ask(question.trim());
  }

  useImperativeHandle(ref, () => ({
    pressSpace: () => void record(true),
    releaseSpace: () => { if (capture.current?.space) stop(); },
    pressChip: index => send(courier.chips[index].question),
  }));

  return <section className="console" aria-label="Interrogation console">
    <Dial value={state.nerve} answer={answer}/>
    <div className="intercom">
      <header>
        <h2>Intercom</h2>
        <span className="questions">{state.questionsRemaining}/3 left {Array.from({ length: 3 }, (_, i) =>
          <i key={i} className={i < state.questionsRemaining ? "lit" : ""}/>)}</span>
      </header>
      <div className="speaker"><i/><span>Saaras v4 · Sarvam 105B · Bulbul v4 Flash</span><i/></div>
      <button className={"talk " + mic} aria-label="Hold to talk" aria-keyshortcuts="Space" disabled={disabled || mic === "processing"}
        onContextMenu={e => e.preventDefault()}
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          void record();
        }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); if (!e.repeat) void record(); }
        }} onKeyUp={e => { if (e.key === "Enter") stop(); }} onBlur={stop}>
        <span><Icon name="mic" size={21}/></span>
        {{ idle: "Hold to talk", request: "Allow microphone", recording: "Listening · release to ask", processing: "Transcribing…" }[mic]}
        {mic === "idle" && <kbd aria-hidden>Space</kbd>}
      </button>
      <form onSubmit={e => { e.preventDefault(); send(input); }}>
        <input ref={field} aria-label="Type a question" placeholder="Type a question…" maxLength={500} value={input}
          disabled={disabled} onChange={e => setInput(e.target.value)}/>
        <button disabled={busy || !input.trim()}>Ask <Icon name="arrow" size={15}/></button>
      </form>
      <p role="status" className="com-status">{waiting ? (notice.startsWith("Asked:") ? notice : "Awaiting reply…") : notice || error || (!state.questionsRemaining ? "No questions left. Stamp a verdict." : "Or select a question")}</p>
      <div className="chips">{courier.chips.map(({ question }, i) => <button key={question} aria-keyshortcuts={String(i + 1)} disabled={busy} onClick={() => send(question)}>
        <span aria-hidden>0{i + 1}</span><kbd aria-hidden>{i + 1}</kbd>{question}
      </button>)}</div>
    </div>
    <div className="stamps">
      <h2>Stamp verdict</h2>
      <div>{(["CLEAR", "HOLD"] as const).map((v, i) => <button className={"stamp " + v} key={v} aria-keyshortcuts={v[0]} disabled={locked} onClick={() => rule(v)}>
        <kbd aria-hidden>{v[0]}</kbd><i aria-hidden/><strong>{v} <span lang="hi">{i ? "रोको" : "जाने दो"}</span></strong>
      </button>)}</div>
    </div>
  </section>;
}
