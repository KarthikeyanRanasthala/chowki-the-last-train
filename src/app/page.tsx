"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { TitleScreen } from "@/components/TitleScreen";
import { CheckpostDesk } from "@/components/CheckpostDesk";
import { FinaleDossier } from "@/components/FinaleDossier";
import { CASES } from "@/lib/cases";
import { createInitialState, gameReducer, type GameState } from "@/lib/gameReducer";
import { type Health, type Usage } from "@/lib/desk";
import { SoundEffects } from "@/lib/soundEffects";
import "./desk.css";
import "./finale.css";

export default function Home() {
  const [state, dispatch] = useReducer(gameReducer, undefined, createInitialState);
  const [sound] = useState(() => new SoundEffects());
  const [muted, setMuted] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [usage, setUsage] = useState<Usage[]>([]);
  const report = useCallback((...entries: Usage[]) => setUsage(rows => rows.concat(entries)), []);
  // Keep the actual stamped papers on the desk while the reducer advances.
  const [stamped, setStamped] = useState<GameState | null>(null);
  const audio = { muted, toggle() {
    sound.mute(!muted);
    setMuted(!muted);
    if (muted && state.status !== "ready") sound.unlock();
    sound.toggle();
  } };

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/sarvam/health", { signal: abort.signal, cache: "no-store" })
      .then(res => res.json()).then(setHealth).catch(() => {
        if (!abort.signal.aborted) setHealth({ configured: false, products: {} as Health["products"] });
      });
    for (const courier of CASES) {
      sound.preload(courier.opening.audio);
      sound.preload(courier.stall.audio);
    }
    return () => { abort.abort(); sound.dispose(); };
  }, [sound]);

  useEffect(() => {
    if (state.status !== "playing") return;
    let last = Date.now();
    function tick() {
      const seconds = Math.floor((Date.now() - last) / 1000);
      if (seconds <= 0) return;
      last += seconds * 1000;
      dispatch({ type: "TICK", seconds });
    }
    const timer = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [state.status]);

  useEffect(() => {
    if (state.status === "playing" && state.secondsRemaining < 360) sound.tick(state.secondsRemaining);
  }, [sound, state.status, state.secondsRemaining]);

  if (state.status === "ready") return <TitleScreen {...audio} health={health} start={() => {
    sound.unlock();
    sound.ambience(true);
    sound.whistle();
    dispatch({ type: "START" });
  }}/>;

  if (state.summary && (!stamped || state.summary.reason === "timeout")) {
    return <FinaleDossier {...audio} sound={sound} summary={state.summary} history={state.history} usage={usage}
      reset={() => {
        sound.ambience(false);
        setUsage([]);
        setStamped(null);
        dispatch({ type: "RESET" });
        window.scrollTo(0, 0);
      }}/>;
  }
  const desk = stamped ?? state;
  return <CheckpostDesk key={desk.caseIndex} state={desk} dispatch={dispatch} {...audio} sound={sound}
    seconds={state.secondsRemaining} score={state.score} usage={usage} report={report}
    row={stamped ? state.history.at(-1) : undefined}
    stamp={verdict => {
      setStamped(state);
      dispatch({ type: "VERDICT", caseId: CASES[state.caseIndex].id, verdict });
    }} next={() => {
      sound.toggle();
      setStamped(null);
      window.scrollTo(0, 0);
    }}/>;
}
