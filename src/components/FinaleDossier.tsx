import { useEffect, useState } from "react";
import type { Usage } from "@/lib/desk";
import { createDossier, exportDossier } from "@/lib/dossier";
import type { ShiftSummary, VerdictRecord } from "@/lib/gameReducer";
import type { SoundEffects } from "@/lib/soundEffects";
import { AudioButton, Icon, RailWheel, type AudioProps } from "./Hardware";
import { RainCanvas } from "./RainCanvas";

type Props = AudioProps & {
  summary: ShiftSummary; history: readonly VerdictRecord[]; usage: Usage[]; sound: SoundEffects; reset: () => void;
};

export function FinaleDossier({ summary, history, usage, sound, reset, ...audio }: Props) {
  const data = createDossier(summary, history, usage);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    const id = setTimeout(() => sound.whistle(), 120);
    return () => clearTimeout(id);
  }, [sound]);

  async function save() {
    setError(false);
    setExporting(true);
    try { await exportDossier(data); }
    catch { setError(true); }
    finally { setExporting(false); }
  }

  return <main className="cinema finale">
    <div className="train-art"><div className="headlight"/></div>
    <RainCanvas/>
    <div className="midnight"><RailWheel wings/><h1>Midnight</h1>
      <p>{summary.reason === "timeout" ? "Time’s up. The Last Express has departed." : "The Last Express has departed."}</p>
    </div>
    <section className="dossier">
      <header><div><span>Indian Railways · Nandipur Junction</span>
        <h2>Shift clearance dossier</h2></div><RailWheel/></header>
      <div className="summary"><div>Final score <b>{summary.score}</b></div><div>Officer rank <strong>{data.rank}</strong></div></div>
      <p className="tally">{summary.correct}/5 correct · {summary.contradictions} proven · {summary.unresolved} unresolved · +{summary.timeBonus} time</p>
      <ol>{data.cases.map(c => <li key={c.id}>
        <span>0{c.id}</span>
        <div><b>{c.name}</b><small>{c.detail}</small></div>
        <div className={c.correct === undefined ? "" : c.correct ? "right" : "wrong"}>{c.verdict}{c.proof && <small>Proof +50</small>}</div>
        <strong>{c.points}</strong>
      </li>)}</ol>
      <div className="telemetry">
        <h3>Sarvam activity · Mean live latency</h3>
        <div>{data.telemetry.map(r => <div key={r.name}><b>{r.name}</b><span>{r.detail}{r.ms !== null && " · " + r.ms + " ms"}</span></div>)}</div>
      </div>
      <div className="final-actions">
        <button onClick={save} disabled={exporting}><Icon name="download"/> Download dossier PNG</button>
        <button onClick={reset}><Icon name="reset"/> Play new shift</button>
      </div>
      {error && <p role="alert">Couldn’t save the PNG. Try downloading again.</p>}
    </section>
    <AudioButton {...audio}/>
  </main>;
}
