import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { mkdirSync, writeFileSync } from "node:fs";
import { CASES } from "../src/lib/cases";

const scripts = { "hi-IN": "devanagari", "ta-IN": "tamil", "bn-IN": "bengali", "kn-IN": "kannada", "mr-IN": "devanagari" };
const directory = "node_modules/@fontsource-variable";

for (const script of new Set(Object.values(scripts))) {
  const font = `noto-sans-${script}`;
  if (!GlobalFonts.registerFromPath(`${directory}/${font}/files/${font}-${script}-wght-normal.woff2`, script)) {
    throw new Error(`Missing ${font}`);
  }
}
GlobalFonts.registerFromPath(`${directory}/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2`, "Latin");
mkdirSync("public/permits", { recursive: true });

for (const courier of CASES) {
  const permit = courier.documents[0];
  const width = 1560;
  const height = 236 + permit.fields.length * 106;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#343b38";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  function print(text: string, x: number, y: number, size: number, maxWidth: number) {
    ctx.font = `${size}px "${scripts[permit.language]}", Latin`;
    ctx.fillText(text, x, y, maxWidth);
  }
  ctx.fillStyle = "#172f37";
  print("NANDIPUR JUNCTION    /    FREIGHT OFFICE", 72, 85, 33, width - 144);
  print(permit.title.native, 72, 164, 56, width - 144);
  permit.fields.forEach(({ label, value, id }, index) => {
    const y = 202 + index * 106;
    ctx.fillStyle = "#aab4b4";
    ctx.fillRect(60, y, width - 120, 2);
    ctx.fillStyle = "#253339";
    print(label.native, 72, y + 69, 42, 570);
    ctx.fillStyle = courier.id === 4 && id === "permit.seal" ? "#a92321" : "#152539";
    print(value.native, 690, y + 69, 46, width - 770);
  });
  writeFileSync(`public/permits/case-${courier.id}.png`, canvas.toBuffer("image/png"));
}
