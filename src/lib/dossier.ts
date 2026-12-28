import { CASES } from "./cases";
import type { ShiftSummary, VerdictRecord } from "./gameReducer";
import { signed, usageRows, type Usage } from "./desk";

const editions = {
  linked: {
    headline: "TEMPLE BELL MASTERMIND CAUGHT AT MIDNIGHT",
    deck: "Vigilance Desk Links #NP-417 & 64 kg Manifest Before Last Express Departs",
  },
  detained: {
    headline: "LAST EXPRESS HELD — FREIGHT RING PARTIALLY EXPOSED",
    deck: "Supervisor Detained at Platform 4 Pending Morning Weighbridge Audit",
  },
  escaped: {
    headline: "STOLEN TEMPLE BELL SLIPS OUT ON MIDNIGHT EXPRESS",
    deck: "Fake Relay Permit Clears Nandipur Junction in Driving Monsoon Rain",
  },
};

export function createDossier(summary: ShiftSummary, history: readonly VerdictRecord[], usage: Usage[]) {
  const mastermind = history.find(row => row.caseId === 5);
  const edition = mastermind?.verdict !== "HOLD" ? editions.escaped :
    mastermind.conspiracyLinked ? editions.linked : editions.detained;
  const kavya = history.find(row => row.caseId === 4);
  const dispatch = !kavya ? null : kavya.verdict === "CLEAR"
    ? "Platform 4 Note: Authorized coffee courier cleared on time — eloping pair boards the 00:00 Express."
    : "Platform 4 Note: Authorized Mysuru courier wrongly detained despite Station Master Seal #SR-88.";
  const rank = summary.correct === 5 && summary.conspiracyLinked ? "Chief Inspector" :
    summary.correct >= 4 ? "Inspector" : summary.correct >= 3 ? "Sub-Inspector" : "Probationer";
  const cases = CASES.map(courier => {
    const row = history.find(entry => entry.caseId === courier.id);
    const proof = !!(row?.validPair && row.correct);
    return {
      name: courier.name, id: courier.id, proof, correct: row?.correct,
      verdict: row?.verdict ?? "Unresolved", points: row ? signed(row.points) : "—",
      detail: !row ? "No ruling before departure" :
        courier.id === 4 ? "Kavya’s trap · Replacement seal authorized" :
        courier.id === 5 ? "Mastermind · " + (row.conspiracyLinked ? "Conspiracy linked" : "Link unproven") :
        courier.id === 3 ? "Weighbridge · 64 kg temple bell" :
        courier.id === 2 ? "Forged origin and dispatch date" : "Brass latches · Verified seal",
    };
  });
  return { ...edition, dispatch, rank, cases, summary, telemetry: usageRows(usage) };
}

export async function exportDossier(data: ReturnType<typeof createDossier>) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1520;
  const ctx = canvas.getContext("2d")!;
  const ink = "#342617", red = "#a12b1d", green = "#175842", ochre = "#755331";
  const slab = '"Roboto Slab Variable",serif', mono = '"JetBrains Mono Variable",monospace';
  const display = '"Oswald Variable",sans-serif', sans = '"Space Grotesk Variable",sans-serif';
  const { summary, rank, cases, telemetry, headline, deck, dispatch } = data;
  ctx.fillStyle = "#10191b";
  ctx.fillRect(0, 0, 1200, 1520);
  const paper = ctx.createLinearGradient(0, 0, 1200, 400);
  paper.addColorStop(0, "#d3b679"); paper.addColorStop(0.19, "#f8edce"); paper.addColorStop(0.85, "#efdfb7"); paper.addColorStop(1, "#d9bf92");
  ctx.fillStyle = paper;
  ctx.fillRect(32, 32, 1136, 1456);
  ctx.fillStyle = "#78441915";
  for (let i = 0; i < 56000; i++) ctx.fillRect(32 + Math.random() * 1135, 32 + Math.random() * 1455, 1.4, 1.4);
  ctx.strokeStyle = ochre;
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 50, 1100, 1420);
  ctx.lineWidth = 1;
  ctx.strokeRect(57, 57, 1086, 1406);

  function line(y: number, width = 1, color = "#79563090") {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(92, y); ctx.lineTo(1108, y); ctx.stroke();
  }
  function write(value: string, x: number, y: number, size: number, color = ink, font = mono, align: CanvasTextAlign = "left", width = 1000) {
    ctx.fillStyle = color; ctx.font = `650 ${size}px ${font}`; ctx.textAlign = align;
    ctx.fillText(value, x, y, width);
  }
  write("NANDIPUR JUNCTION",92,103,20,ochre);
  write("31 DEC   /   00:00",1108,103,20,ochre,mono,"right");
  line(118,2,ink);
  write("THE NANDIPUR CHRONICLE",92,179,54,ink,slab,"left",741);
  write("·",851,177,43,ink,slab,"center");
  ctx.fillStyle = red;
  ctx.fillRect(871,133,237,52);
  write("MIDNIGHT EXTRA",990,171,31,"#fbefd1",display,"center",213);
  line(199,5,ink); line(207,1,ink);
  write(headline,600,278,55,ink,display,"center",1016);
  write(deck,600,322,26,ochre,slab,"center",1016);
  if (dispatch) {
    ctx.fillStyle = "#90532412";
    ctx.fillRect(92,346,1016,55);
    ctx.strokeStyle = ochre;
    ctx.strokeRect(92,346,1016,55);
    write(dispatch,600,381,21,red,sans,"center",988);
  }
  const shiftTop = dispatch ? 439 : 380;
  write("INDIAN RAILWAYS   /   SHIFT CLEARANCE DOSSIER",92,shiftTop,20,ochre);
  line(shiftTop + 13,2,ochre);
  write("FINAL SCORE",95,shiftTop + 49,20,ochre);
  write(String(summary.score),92,shiftTop + 117,68,ink,slab);
  write("OFFICER RANK",1105,shiftTop + 49,20,ochre,mono,"right");
  write(rank,1105,shiftTop + 115,54,green,slab,"right",650);
  write(`${summary.correct}/5 CORRECT   ·   ${summary.contradictions} PROVEN   ·   ${summary.unresolved} UNRESOLVED   ·   +${summary.timeBonus} TIME`,95,shiftTop + 161,23);
  line(shiftTop + 184);
  const rowHeight = dispatch ? 92 : 104;
  cases.forEach((row, index) => {
    const top = shiftTop + 226 + index * rowHeight;
    write("0" + row.id,95,top,25,ochre);
    write(row.name,163,top,32,ink,slab);
    write(row.detail,163,top + 32,21,ochre,mono,"left",575);
    write(row.verdict.toUpperCase(),770,top,28,row.correct === undefined ? ochre : row.correct ? green : red);
    if (row.proof) write("PROOF +50",770,top + 32,21,green);
    write(row.points,1102,top,31,ink,mono,"right");
    line(top + rowHeight - 42);
  });
  write("SARVAM ACTIVITY  /  MEAN LIVE LATENCY",95,1124,23,ochre);
  telemetry.forEach((row, i) => {
    const y = 1164 + i * 38;
    write(row.name,95,y,23);
    write(row.detail,405,y,21,ink,mono,"left",515);
    write(row.ms === null ? "—" : row.ms + " ms",1100,y,22,ochre,mono,"right");
  });
  line(1380);
  write("CHOWKI · THE LAST TRAIN   /   NIGHT SHIFT CLOSED",600,1433,24,red,mono,"center");
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG export unavailable");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Chowki-Verdict-Dossier.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
