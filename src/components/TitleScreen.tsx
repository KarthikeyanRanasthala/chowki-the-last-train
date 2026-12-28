import { useState } from "react";
import { productKeys, products, type Health } from "@/lib/desk";
import { AudioButton, Icon, Instructions, Panel, RailWheel, type AudioProps } from "./Hardware";
import { RainCanvas } from "./RainCanvas";

export function TitleScreen({ start, health, ...audio }: AudioProps & { start: () => void; health: Health | null }) {
  const [help, setHelp] = useState(false);
  return <main className="cinema title-screen">
    <div className="train-art" />
    <RainCanvas />
    <div className="film-frame" aria-hidden><i/><i/><i/><i/></div>
    <header className="title-head">
      <div className="rail-mark"><RailWheel/><div><b>Indian Railways</b><span>Freight division</span></div></div>
      <div className="tools">
        <button className="help" onClick={() => setHelp(true)}><Icon name="book"/> How to play</button>
        <AudioButton {...audio}/>
      </div>
    </header>
    <section className="billing">
      <RailWheel wings/>
      <h1><span className="chowki" data-word="CHOWKI">CHOWKI</span><span className="subtitle">The Last Train</span></h1>
      <div className="flourish" aria-hidden><i/></div>
      <div className="locator"><Icon name="clock" size={16}/>23:54 <em/> <Icon name="place" size={16}/>Nandipur Junction</div>
      <p>Five couriers. Five Indian languages.<br/>One stolen temple bell.</p>
      <button className="brass start" onClick={start}><span>Begin night shift</span><Icon name="arrow" size={25}/></button>
      <span className="departure">Six minutes until departure</span>
    </section>
    <footer className="status-line">
      <span className="status-caption">Sarvam AI <b>{!health ? "Checking" : health.configured ? "Configured" : "Local mode"}</b></span>
      <div>{productKeys.map(key => {
        const ready = health?.configured && health.products[key];
        return <span key={key} title={health?.products[key]}><i className={ready ? "led on" : "led"}/>{products[key]}</span>;
      })}</div>
    </footer>
    {help && <Panel title="Night shift instructions" onClose={() => setHelp(false)}>
      <Instructions/><p className="small-note">The Last Express departs at midnight. Finish all five checks to earn a point for every second left.</p>
      <button className="brass" onClick={start}>Begin night shift <Icon name="arrow"/></button>
    </Panel>}
  </main>;
}
