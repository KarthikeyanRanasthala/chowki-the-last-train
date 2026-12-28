import { useEffect, useRef, useState } from "react";
import type { Expression, GameCase } from "@/lib/cases";
import type { SoundEffects } from "@/lib/soundEffects";
import type { Speech } from "@/lib/desk";
import { RainCanvas } from "./RainCanvas";
import { Icon } from "./Hardware";

function Waveform({ sound }: { sound: SoundEffects }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d"), analyser = sound.analyser;
    if (!ctx || !analyser) return;
    const bins = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;
    function draw() {
      if (!ctx || !analyser) return;
      analyser.getByteFrequencyData(bins);
      ctx.clearRect(0, 0, 180, 44);
      ctx.fillStyle = "#e9b361";
      for (let i = 0; i < 30; i++) {
        const amp = Math.max(2, (bins[1 + Math.floor(i ** 1.34)] / 255) ** 1.7 * 42);
        ctx.fillRect(i * 6, 22 - amp / 2, 3, amp);
      }
      frame = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sound]);
  return <canvas aria-hidden width={180} height={44} ref={canvas}/>;
}

export function WindowStage({ courier, sound, speech, expression, pending }: {
  courier: GameCase; sound: SoundEffects; speech: Speech; expression: Expression; pending: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const alternate = courier.id === 2 || courier.id === 5;
  return <section className={"window-stage " + expression} aria-label="Courier window">
    <div className="portrait">
      <div className="arrival"><div className="breathing">
        <img src={`/art/courier-${courier.id}-calm.jpg`} alt={courier.name} draggable={false}/>
        {alternate && <img className={loaded && expression === "cracked" ? "shifted" : "alternate"}
          src={`/art/courier-${courier.id}-cracked.jpg`} alt="" onLoad={() => setLoaded(true)} onError={() => setLoaded(false)} draggable={false}/>}
      </div></div>
      <RainCanvas windowPane/>
      <div className="pane-light"/>
      <div className="courier-no">Courier 0{courier.id} / 05</div>
      <div className="identity"><span>{courier.languageName}</span><h2>{courier.name}</h2><p>{courier.role}</p></div>
    </div>
    <div className="captions">
      <header><Waveform sound={sound}/>
        <button className="replay" disabled={!speech.audio || pending} onClick={() => {
          sound.unlock();
          if (speech.audio) void sound.play(speech.audio).then(ok => setFailed(!ok));
        }}><Icon name="replay" size={15}/>{speech.audio ? "Replay voice" : "Text only"}</button>
      </header>
      <div aria-live="polite">
        <p className="font-indic" lang={courier.language}>{speech.native}</p>
        <p className="english">“{speech.english}”</p>
      </div>
      {failed && <small>Recording unavailable. Read the captions.</small>}
    </div>
  </section>;
}
