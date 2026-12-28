import { useEffect, useId, useRef, type ReactNode } from "react";

const paths = {
  sound: "M3 9v6h4l5 4V5L7 9H3 M16 8q4 4 0 8 M19 5q7 7 0 14",
  mute: "M3 9v6h4l5 4V5L7 9H3 M16 9l6 6m0-6-6 6",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.4",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  close: "M5 5l14 14M5 19L19 5",
  arrow: "M2 12h19m-7-7 7 7-7 7",
  replay: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6",
  pin: "M6 4h12l-2 3v4l3 4H5l3-4V7ZM12 15v7",
  download: "M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5",
  scan: "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M1 12h22",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 5v7l5 3",
  place: "M12 22C9 18 4 14 4 9a8 8 0 1 1 16 0c0 5-5 9-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  reset: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
  move: "M3 9h18M3 13h18M3 17h18",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]} /></svg>;
}

export function RailWheel({ wings = false }: { wings?: boolean }) {
  return <svg aria-hidden className={wings ? "wings" : "wheel"} viewBox={wings ? "-126 -28 252 56" : "-28 -28 56 56"} fill="none" stroke="currentColor">
    {wings && [1, -1].map(n => <g key={n} transform={`scale(${n} 1)`} fill="currentColor" stroke="none">
      <path d="M29-11h96l-12 6H29zM29-2h78l-11 5H29zM29 6h59l-11 5H27zM26 14h41l-12 4H23z"/>
    </g>)}
    <circle r="25" strokeWidth="2.4"/><circle r="20.5" strokeWidth="1.3"/>
    {Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 5V20" strokeWidth="2.4" transform={`rotate(${22.5 * i})`} />)}
    <circle r="5" strokeWidth="3"/><circle r="1.3" fill="currentColor"/>
  </svg>;
}

export type AudioProps = { muted: boolean; toggle: () => void };
export function AudioButton({ muted, toggle }: AudioProps) {
  return <button className="tool-key" onClick={toggle} aria-label={muted ? "Unmute audio" : "Mute audio"} title={muted ? "Unmute audio" : "Mute audio"}>
    <Icon name={muted ? "mute" : "sound"} size={20}/>
  </button>;
}

export function Panel({ title, children, onClose, variant = "" }: {
  title: string; children: ReactNode; onClose?: () => void; variant?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby={id} className={"panel " + variant}
    onCancel={e => { e.preventDefault(); onClose?.(); }}
    onClick={e => { if (e.target === ref.current) onClose?.(); }}>
    <div className="panel-inset">
      <header><h2 id={id}>{title}</h2>{onClose && <button aria-label="Close" onClick={onClose}><Icon name="close" size={23}/></button>}</header>
      {children}
    </div>
  </dialog>;
}

export function Instructions() {
  return <><ol className="instructions">
    <li><b>Inspect the papers.</b> Decode each document into English. Slide the permit under the lamp to read the scan.</li>
    <li><b>Question the courier.</b> Ask up to three questions by voice, text or a radio key. Nerves alone prove nothing.</li>
    <li><b>Pin the evidence.</b> Tap two conflicting fields to link them. A proven hold earns 50 extra points. A conspiracy link adds 250.</li>
    <li><b>Stamp your verdict.</b> Clear genuine freight or hold a forgery for 100 points. A wrongful hold costs 150. A missed fraud costs 200.</li>
  </ol>
    <div className="shortcut-list">
      <h3>Desk shortcuts</h3>
      <span><kbd>Space</kbd> Hold to talk</span><span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> Ask a question</span>
      <span><kbd>C</kbd> Clear freight</span><span><kbd>H</kbd> Hold freight</span>
      <span><kbd>R</kbd> Replay voice</span><span><kbd>L</kbd> Toggle case log</span>
    </div>
  </>;
}
