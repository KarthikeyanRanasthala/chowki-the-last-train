import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type PointerEvent } from "react";
import type { CaseDocument, DocumentId, GameCase, Verdict } from "@/lib/cases";
import type { GameAction, GameState } from "@/lib/gameReducer";
import { post, type Mode, type Report } from "@/lib/desk";
import type { SoundEffects } from "@/lib/soundEffects";
import { Icon, Panel, RailWheel } from "./Hardware";

type Point = { x: number; y: number };
type Scan = { mode: Mode; markdown: string; jobId: string | null; elapsedMs: number };
type Translation = { translated_text: string; elapsedMs: number; mode: Mode };
type Props = {
  courier: GameCase; sound: SoundEffects; state: GameState; dispatch: Dispatch<GameAction>; report: Report; verdict?: Verdict;
};
type Drag = {
  pointer: number; id: DocumentId; start: Point; offset: Point; moved: boolean; element: HTMLElement;
};

function Lamp() {
  return <svg viewBox="0 0 138 85" className="lamp" aria-hidden>
    <defs>
      <linearGradient id="brass" x2=".92" y2=".22">
        <stop stopColor="#362111"/><stop offset=".24" stopColor="#ac7841"/><stop offset=".4" stopColor="#ffd38b"/><stop offset=".7" stopColor="#9c6024"/><stop offset="1" stopColor="#25160d"/>
      </linearGradient>
      <radialGradient id="bulb"><stop stopColor="#fffdeb"/><stop offset=".7" stopColor="#ffc750"/><stop offset="1" stopColor="#d58831"/></radialGradient>
    </defs>
    <g stroke="#69411e" fill="url(#brass)">
      <path d="M91 0v13L36 42l-6-8L72 0Z"/><circle cx="87" cy="6" r="11"/>
      <g transform="rotate(-17 48 43)">
        <path d="M40 20h17v19H40Z"/><rect x="34" y="29" width="29" height="11" rx="5"/>
        <path d="M5 61Q14 41 36 37H60Q83 43 91 61Z"/>
        <ellipse cx="48" cy="61" rx="44" ry="10"/>
        <ellipse cx="48" cy="62" rx="39" ry="7" fill="url(#bulb)" stroke="#ffce68"/>
        <ellipse cx="48" cy="63" rx="12" ry="7" fill="#fff7c8" stroke="none"/>
      </g>
    </g>
  </svg>;
}

function Ring() {
  return <svg className="grease-ring" viewBox="0 0 220 42" preserveAspectRatio="none" aria-hidden>
    <path d="M174 4C134 0 13 0 5 20S143 46 202 31S166 -1 52 6" strokeWidth="2.6"/>
    <path d="M170 38C-14 47 -62 5 118 2" strokeWidth="1.4"/>
  </svg>;
}

export function DeskWorkspace({ courier, sound, state, dispatch, report, verdict }: Props) {
  const caseId = courier.id;
  const board = useRef<HTMLDivElement>(null);
  const lamp = useRef<HTMLButtonElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppress = useRef(false);
  const [front, setFront] = useState<DocumentId>("permit");
  const [moving, setMoving] = useState<DocumentId>();
  const [offsets, setOffsets] = useState<Partial<Record<DocumentId, Point>>>({});
  const [line, setLine] = useState<Point[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [beam, setBeam] = useState(false);
  const [scan, setScan] = useState<Scan>();
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState(false);
  const [translations, setTranslations] = useState<Partial<Record<DocumentId, Translation>>>({});
  const [hidden, setHidden] = useState<Partial<Record<DocumentId, boolean>>>({});
  const [reading, setReading] = useState<DocumentId>();
  const requests = useRef<AbortController | null>(null);
  const scanTimer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!verdict) return;
    // Phone users stamp from below the papers. Show the impact on the permit.
    const mark = board.current?.querySelector(".ink");
    const box = mark?.getBoundingClientRect();
    if (box && (box.top < 85 || box.bottom > innerHeight)) mark?.scrollIntoView({ block: "center" });
  }, [verdict]);

  const fetchScan = useCallback(async (signal: AbortSignal) => {
    setScanning(true);
    setScanError(false);
    try {
      const result = await post<Scan>("doc-ai", { caseId }, signal);
      if (signal.aborted) return;
      setScan(result);
      report({ product: "document", mode: result.mode, ms: result.elapsedMs });
    } catch {
      if (!signal.aborted) setScanError(true);
    } finally {
      if (!signal.aborted) setScanning(false);
    }
  }, [caseId, report]);

  useEffect(() => {
    const abort = requests.current = new AbortController();
    // Defer the prefetch one task so a StrictMode mount cannot bill twice.
    const timer = window.setTimeout(() => void fetchScan(abort.signal), 0);
    return () => {
      clearTimeout(timer);
      clearTimeout(scanTimer.current);
      abort.abort();
    };
  }, [fetchScan]);

  function inspect() {
    if (beam) return;
    sound.toggle();
    dispatch({ type: "INSPECT", caseId, documentId: "permit" });
    setFront("permit");
    setBeam(true);
    if (scanError) void fetchScan(requests.current!.signal);
    scanTimer.current = window.setTimeout(() => { setDrawer(true); setBeam(false); }, 540);
  }

  async function decode(doc: CaseDocument) {
    const id = doc.id;
    sound.toggle();
    if (state.decoded[id]) {
      setHidden(old => ({ ...old, [id]: !old[id] }));
      return;
    }
    dispatch({ type: "DECODE", caseId, documentId: id });
    const signal = requests.current!.signal;
    const input = [doc.title.native, ...doc.fields.map(f => f.label.native + " — " + f.value.native)].join("\n");
    try {
      const result = await post<Translation>("translate", { input, source_language_code: doc.language }, signal);
      if (signal.aborted) return;
      setTranslations(old => ({ ...old, [id]: result }));
      report({ product: "translate", mode: result.mode, ms: result.elapsedMs });
    } catch {
      if (signal.aborted) return;
      setTranslations(old => ({ ...old, [id]: { mode: "fallback", translated_text: "", elapsedMs: 0 } }));
      report({ product: "translate", mode: "unavailable", ms: 0 });
    }
  }

  useLayoutEffect(() => {
    const area = board.current!;
    function measure() {
      if (state.pinned.length !== 2) { setLine([]); return; }
      const bounds = area.getBoundingClientRect();
      const points = state.pinned.map(id => {
        const rect = area.querySelector(`[data-field="${id}"]`)!.getBoundingClientRect();
        return { x: rect.left - bounds.left + rect.width / 2, y: rect.top - bounds.top + rect.height / 2 };
      });
      setLine(points);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    area.querySelectorAll("article").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [state.pinned, offsets, moving, hidden, state.decoded]);

  useEffect(() => {
    const reset = () => setOffsets({});
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);

  function down(e: PointerEvent<HTMLElement>, doc: CaseDocument) {
    if (e.button !== 0 || !e.isPrimary) return;
    suppress.current = false;
    setFront(doc.id);
    dispatch({ type: "INSPECT", caseId, documentId: doc.id });
    const target = e.target as HTMLElement;
    if (target.closest(".decode-tools") || (e.pointerType === "touch" && target.closest(".field"))) return;
    if (!target.closest(".field")) e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, id: doc.id, start: { x: e.clientX, y: e.clientY },
      offset: offsets[doc.id] ?? { x: 0, y: 0 }, moved: false, element: e.currentTarget };
  }

  function move(e: PointerEvent<HTMLElement>) {
    const item = drag.current;
    if (!item || item.pointer !== e.pointerId || !e.buttons) return;
    const dx = e.clientX - item.start.x, dy = e.clientY - item.start.y;
    if (!item.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      item.element.setPointerCapture(e.pointerId);
      item.moved = suppress.current = true;
      setMoving(item.id);
      sound.paper();
    }
    const area = board.current!;
    const x = Math.max(8 - item.element.offsetLeft, Math.min(item.offset.x + dx,
      area.clientWidth - item.element.offsetLeft - item.element.offsetWidth - 8));
    const y = Math.max(6 - item.element.offsetTop, Math.min(item.offset.y + dy,
      area.clientHeight - item.element.offsetTop - item.element.offsetHeight - 8));
    setOffsets(old => ({ ...old, [item.id]: { x, y } }));
  }

  function drop(e: PointerEvent<HTMLElement>) {
    const item = drag.current;
    if (!item || item.pointer !== e.pointerId) return;
    drag.current = null;
    setMoving(undefined);
    if (!item.moved) return;
    sound.paper();
    const zone = lamp.current!.getBoundingClientRect(), paper = item.element.getBoundingClientRect();
    if (item.id === "permit" && e.type !== "pointercancel" && paper.top < zone.bottom && paper.right > zone.left && paper.left < zone.right) {
      setOffsets(old => ({ ...old, permit: undefined }));
      inspect();
    }
  }

  const liveText = reading && translations[reading];
  return <section className="workspace" aria-label="Inspection desk">
    <div className="board" ref={board}>
      <button className={"lamp-zone" + (moving === "permit" ? " targeted" : "")} onClick={inspect} ref={lamp}>
        <Lamp/><span><b><Icon name="scan" size={16}/> Scan under lamp · Vision</b>
        <small>Drag permit here or click to scan</small></span>
      </button>
      <div className="documents">
        {courier.documents.map((doc, index) => {
          const offset = offsets[doc.id], decoded = state.decoded[doc.id] && !hidden[doc.id];
          const translation = translations[doc.id];
          return <article key={doc.id} aria-label={doc.title.english} className={`paper ${doc.id} ${moving === doc.id ? "moving" : ""} ${decoded ? "translated" : ""}`}
            style={{ translate: `${offset?.x || 0}px ${offset?.y || 0}px`, zIndex: index === 0 && verdict ? 6 : front === doc.id ? 4 : index === 0 ? 1 : 2 }}
            onPointerDown={e => down(e, doc)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
            onFocus={() => setFront(doc.id)}
            onClickCapture={e => { if (suppress.current && e.detail) { e.stopPropagation(); suppress.current = false; } }}>
            <header>
              <div className="doc-id">{index === 0 ? <><RailWheel/> Indian Railways</> : <>Nandipur Jn. · {doc.language.slice(0, 2)}</>}<Icon name="move" size={16}/></div>
              <h3>{doc.title.english}</h3>
              <span className="native-title" lang={doc.language}>{doc.title.native}</span>
            </header>
            <div className="fields">
              {doc.fields.map(f => <button key={f.id} data-field={f.id} className="field" aria-pressed={state.pinned.includes(f.id)}
                onClick={() => { sound.pencil(); dispatch({ type: "PIN", caseId, fieldId: f.id }); }}>
                <span><span lang={doc.language}>{f.label.native}</span>{decoded && <small>{f.label.english}</small>}</span>
                <strong><span lang={doc.language}>{f.value.native}</span>{decoded && f.value.native !== f.value.english && <small>{f.value.english}</small>}</strong>
                {state.pinned.includes(f.id) && <Ring/>}
              </button>)}
            </div>
            <div className="decode-tools">
              <button className="decode" aria-pressed={!!decoded} onClick={() => void decode(doc)}>
                <i/>{decoded ? "English on" : "Decode"}
              </button>
              {translation?.mode === "live" ? <button className="mayura" onClick={() => setReading(doc.id)}>Mayura ↗</button>
                : <span>{translation ? "Local" : state.decoded[doc.id] ? "Linking…" : "Mayura v1"}</span>}
            </div>
            {index === 0 && <div className="paper-foot"><span>Form 31-B</span><span>Freight office</span></div>}
            {index === 0 && verdict && <>
              <div className={"ink " + verdict}>{verdict}</div>
              <div className={"striker " + verdict} aria-hidden><i/></div>
            </>}
            {index === 0 && beam && <i className="beam"/>}
          </article>;
        })}
      </div>
      {line.length === 2 && <svg aria-hidden className="thread">
        <path d={`M${line[0].x} ${line[0].y}Q${(line[0].x + line[1].x) / 2} ${(line[0].y + line[1].y) / 2 + 32} ${line[1].x} ${line[1].y}`}/>
        {line.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r="4.3"/>)}
      </svg>}
    </div>
    <footer className="pins">
      <span><Icon name="pin" size={16}/>{state.pinned.length}/2 {state.pinned.length === 2 ? "Contradiction pinned" : "Pin conflicting fields"}</span>
      {state.pinned.length > 0 && <button onClick={() => { sound.toggle(); dispatch({ type: "CLEAR_PINS", caseId }); }}>Clear pins</button>}
      <button title="Reset papers" aria-label="Reset papers" onClick={() => { sound.paper(); setOffsets({}); }}><Icon name="reset" size={16}/></button>
    </footer>
    {drawer && <Panel title="Sarvam Vision · Permit OCR" variant="vision" onClose={() => setDrawer(false)}>
      <div className="vision-actions">
        <span role="status">{scanning ? "Scanning…" : scanError ? "Offline" : scan?.mode} {scan && !scanning && !scanError && " · " + scan.elapsedMs + " ms"}</span>
        <button disabled={scanning} onClick={() => { sound.toggle(); void fetchScan(requests.current!.signal); }}><Icon name="replay" size={15}/> Live rescan</button>
      </div>
      {scan?.jobId && <p className="small-note">Job ID · {scan.jobId}</p>}
      <img src={`/permits/case-${caseId}.png`} alt={courier.name + " original freight permit"}/>
      <h3>{scan?.mode === "fallback" ? "Local permit text · OCR unavailable" : "Extracted Permit Text"}</h3>
      {scan?.markdown ? (() => {
        const rows = [...scan.markdown.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m =>
          [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(c => c[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean)
        ).filter(r => r.length > 0);
        return rows.length > 0 ? <>
          <div className="ocr-ledger font-indic" lang={courier.language}>
            {rows.map((cells, idx) => cells.length === 1
              ? <div key={idx} className="ocr-head">{cells[0]}</div>
              : <div key={idx} className="ocr-row"><span>{cells[0]}</span><b>{cells.slice(1).join(" · ")}</b></div>)}
          </div>
          <details className="ocr-raw"><summary>View raw OCR Markdown</summary><pre>{scan.markdown}</pre></details>
        </> : <pre>{scan.markdown}</pre>;
      })() : <pre>{scanning ? "Reading permit…" : "No scan. Try a rescan."}</pre>}
      <p className="small-note">Repeat scans may return a cached result for the same permit.</p>
    </Panel>}
    {liveText && <Panel title="Mayura v1 · Live translation" onClose={() => setReading(undefined)}>
      <p className="small-note">Indian English · {liveText.elapsedMs} ms</p>
      <pre>{liveText.translated_text}</pre>
      <p className="small-note">The desk uses verified field translations so names and numbers stay consistent.</p>
    </Panel>}
  </section>;
}
