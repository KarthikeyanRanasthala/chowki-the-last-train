import { CASES } from "./cases";
import type { ShiftSummary, VerdictRecord } from "./gameReducer";
import { signed, usageRows, type Usage } from "./desk";

export function createDossier(summary: ShiftSummary, history: readonly VerdictRecord[], usage: Usage[]) {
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
  return { rank, cases, summary, telemetry: usageRows(usage) };
}

export async function exportDossier(data: ReturnType<typeof createDossier>) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1520;
  const ctx = canvas.getContext("2d")!;
  const ink = "#342617", red = "#a12b1d", green = "#175842", ochre = "#755331";
  const slab = '"Roboto Slab Variable",serif', mono = '"JetBrains Mono Variable",monospace';
  const { summary, rank, cases, telemetry } = data;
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

  function line(y: number) {
    ctx.strokeStyle = "#79563090";
    ctx.beginPath(); ctx.moveTo(92, y); ctx.lineTo(1108, y); ctx.stroke();
  }
  function write(value: string, x: number, y: number, size: number, color = ink, font = mono, align: CanvasTextAlign = "left", width = 1000) {
    ctx.fillStyle = color; ctx.font = `650 ${size}px ${font}`; ctx.textAlign = align;
    ctx.fillText(value, x, y, width);
  }
  write("INDIAN RAILWAYS     ✦     NANDIPUR JUNCTION     ✦     31 DEC",600,110,22,ochre,mono,"center");
  write("CHOWKI · THE LAST TRAIN",600,192,65,ink,slab,"center");
  write("S H I F T   C L E A R A N C E   D O S S I E R",600,249,25,red,mono,"center");
  line(280);
  write("FINAL SCORE",95,334,22,ochre);
  write(String(summary.score),92,422,88,ink,slab);
  write("OFFICER RANK",480,334,22,ochre);
  write(rank,480,409,54,green,slab);
  write(`${summary.correct}/5 CORRECT   ·   ${summary.contradictions} PROVEN   ·   ${summary.unresolved} UNRESOLVED   ·   +${summary.timeBonus} TIME`,95,478,23);
  line(511);
  cases.forEach((row, index) => {
    const top = 570 + index * 105;
    write("0" + row.id,95,top,25,ochre);
    write(row.name,163,top,34,ink,slab);
    write(row.detail,163,top + 34,21,ochre);
    write(row.verdict.toUpperCase(),770,top,29,row.correct === undefined ? ochre : row.correct ? green : red);
    if (row.proof) write("PROOF +50",770,top + 34,21,green);
    write(row.points,1102,top,31,ink,mono,"right");
    line(top + 56);
  });
  write("SARVAM ACTIVITY  /  MEAN LIVE LATENCY",95,1100,23,ochre);
  telemetry.forEach((row, i) => {
    const y = 1144 + i * 40;
    write(row.name,95,y,23);
    write(row.detail,405,y,21,ink,mono,"left",515);
    write(row.ms === null ? "—" : row.ms + " ms",1100,y,22,ochre,mono,"right");
  });
  line(1380);
  write("LAST EXPRESS   ·   00:00   ·   NIGHT SHIFT CLOSED",600,1433,24,red,mono,"center");
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG export unavailable");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Chowki-Verdict-Dossier.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
