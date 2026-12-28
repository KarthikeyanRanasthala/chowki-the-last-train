import { useEffect, useRef, useState, type Dispatch } from "react";
import { CASES, type Verdict } from "@/lib/cases";
import { post, signed, usageRows, type Answer, type Report, type Speech, type Usage } from "@/lib/desk";
import { shiftClock, type GameAction, type GameState, type VerdictRecord } from "@/lib/gameReducer";
import type { SoundEffects } from "@/lib/soundEffects";
import { AudioButton, Icon, Instructions, Panel, RailWheel, type AudioProps } from "./Hardware";
import { DeskWorkspace } from "./DeskWorkspace";
import { WindowStage } from "./WindowStage";
import { IntercomConsole, type IntercomKeys } from "./IntercomConsole";

type Props = AudioProps & {
  state: GameState; dispatch: Dispatch<GameAction>; sound: SoundEffects; seconds: number; score: number;
  usage: Usage[]; report: Report; row?: VerdictRecord; stamp: (verdict: Verdict) => void; next: () => void;
};

function VerdictPanel({ row, next }: { row: VerdictRecord; next: () => void }) {
  const courier = CASES[row.caseId - 1];
  return <Panel title={`Case 0${row.caseId} · ${courier.name}`} variant="verdict-panel">
    <div className={row.correct ? "correct ruling" : "ruling"}>
      <strong>{row.correct ? "Correct ruling" : row.verdict === "HOLD" ? "Wrongful hold" : "Missed fraud"}</strong>
      <b>{signed(row.points)}</b>
    </div>
    {row.correct && <div className="point-list">+100 verdict {row.validPair && " · +50 proof"}{row.conspiracyLinked && " · +250 conspiracy"}</div>}
    <p>{courier.debrief}</p>
    <button className="brass" onClick={next}>{row.caseId === 5 ? "Midnight arrival" : "Next courier"}<Icon name="arrow"/></button>
  </Panel>;
}

// The shift clock and its announcements survive courier changes, including judge jumps.
export function CheckpostDesk(props: Props) {
  const { seconds, sound, row, state } = props;
  const previous = useRef(seconds);
  const [arrival, setArrival] = useState<number>();
  useEffect(() => {
    const crossing = [30, 120].find(cue => previous.current > cue && seconds <= cue);
    previous.current = seconds;
    if (crossing) {
      sound.locomotivePass();
      setArrival(crossing);
    }
  }, [seconds, sound]);
  useEffect(() => {
    if (!arrival) return;
    const timer = window.setTimeout(() => setArrival(undefined), 3200);
    return () => clearTimeout(timer);
  }, [arrival]);

  return <main className={"checkpost" + (row ? " impact" : "") + (arrival ? " rattle" : "")}>
    <CourierDesk key={state.caseIndex} {...props}/>
    {arrival && <p role="status" className="platform-toast" key={arrival}>
      {arrival === 120 ? "23:58 · Last Express approaching Platform 4" : "23:59:30 · Last Express at Platform 4"}
    </p>}
  </main>;
}

function CourierDesk({ state, dispatch, sound, seconds, score, usage, report, row, stamp, next, ...audio }: Props) {
  const courier = CASES[state.caseIndex], caseId = courier.id;
  const [panel, setPanel] = useState<"log" | "info" | null>(null);
  const [speech, setSpeech] = useState<Speech>(courier.opening);
  const [answer, setAnswer] = useState<Answer>();
  const [error, setError] = useState("");
  const [showVerdict, setShowVerdict] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const intercom = useRef<IntercomKeys>(null);
  const replayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    sound.paper();
    void sound.play(courier.opening.audio, caseId === 1 ? 0.7 : 0.16);
    return () => {
      controller.current?.abort();
      sound.stopVoice();
    };
  }, [courier, caseId, sound]);

  useEffect(() => {
    if (!row) return;
    const timer = window.setTimeout(() => setShowVerdict(true), 535);
    return () => clearTimeout(timer);
  }, [row]);

  async function ask(question: string) {
    if (!question.trim() || !state.questionsRemaining || controller.current || row) return;
    const requestId = `${caseId}-${performance.now()}`;
    const abort = controller.current = new AbortController();
    dispatch({ type: "ASK", caseId, requestId });
    setError("");
    setSpeech(courier.stall);
    void sound.play(courier.stall.audio);
    try {
      const result = await post<Answer>("interrogate", { caseId, question }, abort.signal);
      if (abort.signal.aborted) return;
      sound.stopVoice();
      const { prism, latencyMs, nativeReply, englishCaption, audio } = result;
      dispatch({ type: "ANSWER", caseId, requestId, prism });
      setAnswer(result);
      report({ product: "prism", mode: prism.mode, ms: latencyMs.prism },
        { product: "conversations", mode: result.replyMode, ms: latencyMs.conversation },
        { product: "tts", mode: result.audioMode, ms: latencyMs.tts });
      sound.needle();
      setSpeech({ native: nativeReply, english: englishCaption, audio });
      if (audio) void sound.play(audio);
      // On phones, bring the speaking courier back into view if the officer is
      // still at the intercom. Don't interrupt an inspection or a modal.
      const mic = document.querySelector(".talk");
      const top = mic?.getBoundingClientRect().top;
      if (matchMedia("(max-width: 700px)").matches && top !== undefined && top < innerHeight &&
          !document.querySelector("dialog[open]")) {
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
        window.scrollTo(0, 0);
      }
    } catch {
      if (abort.signal.aborted) return;
      sound.stopVoice();
      setSpeech(speech);
      dispatch({ type: "CANCEL_QUESTION", caseId, requestId });
      setError("Line disconnected. Question refunded. Try again.");
    } finally {
      if (!abort.signal.aborted) controller.current = null;
    }
  }

  function rule(verdict: Verdict) {
    if (row) return;
    controller.current?.abort();
    sound.stopVoice();
    sound.stamp();
    stamp(verdict);
  }
  function open(value: typeof panel) { sound.toggle(); setPanel(value); }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (row || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input,textarea,select"))) return;
      const key = event.key.toLowerCase();
      if (panel || document.querySelector("dialog[open]")) {
        if (panel === "log" && key === "l" && !event.repeat) open(null);
        return;
      }
      // Suppress both scrolling and the focused button's native Space click, including repeats.
      if (key === " ") event.preventDefault();
      if (event.repeat) return;
      switch (key) {
        case " ": intercom.current?.pressSpace(); break;
        case "1": case "2": case "3": intercom.current?.pressChip(Number(key) - 1); break;
        case "c": rule("CLEAR"); break;
        case "h": rule("HOLD"); break;
        case "r": replayRef.current?.click(); break;
        case "l": open("log"); break;
      }
    }
    const release = () => intercom.current?.releaseSpace();
    const keyup = (event: KeyboardEvent) => { if (event.key === " ") release(); };
    window.addEventListener("keydown", shortcut);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", release);
    };
  });

  return <>
    <div className="desk-view" inert={!!row}>
      <header className="station">
        <div className="station-name"><RailWheel/><div><b>Chowki</b><span>Nandipur Jn.</span></div></div>
        <div className={"clock" + (seconds <= 60 ? " urgent" : "")}><time>{shiftClock(seconds)}</time><span>Departs 00:00</span></div>
        <ol className="pips" aria-label="Courier progress">{CASES.map(c => {
          const old = state.history.find(h => h.caseId === c.id);
          return <li key={c.id} aria-current={c === courier ? "step" : undefined} className={old ? old.correct ? "good" : "bad" : ""}>
            <i/>{c.id} {c.language.slice(0, 2)}
          </li>;
        })}</ol>
        <div className="score"><span>Score</span><b>{score}</b></div>
        <div className="tools">
          <button className="help" aria-label="Case log" aria-keyshortcuts="L" onClick={() => open("log")}><Icon name="book"/><span>Case log</span></button>
          <AudioButton {...audio}/>
          <button className="tool-key" aria-label="Info / Sarvam Stack" title="Info / Sarvam Stack" onClick={() => open("info")}><Icon name="info" size={20}/></button>
        </div>
        <nav className="desk-links" aria-label="Jump to workspace">
          <button onClick={() => window.scrollTo(0, 0)}>Courier</button>
          <button onClick={() => document.querySelector(".workspace")?.scrollIntoView()}>Papers</button>
          <button onClick={() => document.querySelector(".console")?.scrollIntoView()}>Intercom &amp; stamps</button>
        </nav>
      </header>
      <div className="desk-layout">
        <WindowStage {...{ courier, sound, speech, replayRef }} expression={answer?.expression ?? "calm"} pending={!!state.pendingQuestion}/>
        <DeskWorkspace {...{ courier, sound, state, dispatch, report }} verdict={row?.verdict}/>
        <IntercomConsole ref={intercom} {...{ courier, state, sound, answer, ask, error, report, rule }} locked={!!row}/>
      </div>
    </div>
    {showVerdict && row && <VerdictPanel row={row} next={next}/>}
    {panel === "log" && <Panel title="Case log · Freight register" variant="log-drawer" onClose={() => open(null)}>
      {!state.history.length && <p>No verdicts yet. Stamped cases will be filed here.</p>}
      {state.history.map(entry => {
        const c = CASES[entry.caseId - 1];
        const weights = c.documents.flatMap(d => d.fields.filter(f => f.id.endsWith(".weight")).map(f => d.title.english + " " + f.value.english));
        return <article key={c.id} className="log-row">
          <b>0{c.id} · {c.name} · {entry.verdict} {signed(entry.points)}</b>
          <small>{[c.documents[0].fields[0].value.english, ...weights].join(" · ")}</small>
          <p>{c.debrief}</p>
        </article>;
      })}
    </Panel>}
    {panel === "info" && <Panel title="Info / Sarvam Stack" onClose={() => open(null)}>
      <Instructions/>
      <details className="stack" open><summary>Sarvam activity · mean live latency</summary>
        {usageRows(usage).map(r => <div key={r.name}><span>{r.name}</span> {r.detail}{r.ms !== null && " · " + r.ms + " ms"}</div>)}
        <p>Openings and pauses are recorded Bulbul voices. Only returned API results count here.</p>
      </details>
      <details className="stack"><summary>Judge fast-forward / Jump case</summary>
        <p>Skipped cases stay unresolved. Going back removes later verdicts. The clock keeps running.</p>
        {CASES.map(c => <button key={c.id} disabled={courier === c} onClick={() => {
          open(null); dispatch({ type: "JUMP", caseId: c.id }); window.scrollTo(0, 0);
        }}>0{c.id} · {c.name} · {c.languageName}</button>)}
      </details>
    </Panel>}
  </>;
}
