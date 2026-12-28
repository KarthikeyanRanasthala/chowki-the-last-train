import type { Reply } from "./cases";
import type { Telemetry } from "./server/interrogation";

export const products = {
  stt: "Saaras v4", prism: "Prism", conversations: "Sarvam 105B", tts: "Bulbul v4 Flash",
  translate: "Mayura v1", document: "Vision",
};

export type Product = keyof typeof products;
export const productKeys = Object.keys(products) as Product[];
export type Health = { configured: boolean; products: Record<Product, string> };
export type Mode = "live" | "fallback" | "cached" | "unavailable";
export type Usage = { product: Product; mode: Mode; ms: number };
export type Report = (...entries: Usage[]) => void;
export type Answer = Reply & {
  prism: Telemetry;
  audio: string | null;
  replyMode: Mode;
  audioMode: Mode;
  latencyMs: { prism: number; conversation: number; tts: number; total: number };
};
export type Speech = { native: string; english: string; audio: string | null };

export async function post<T>(route: string, data: object, signal: AbortSignal): Promise<T> {
  const body = data instanceof FormData ? data : JSON.stringify(data);
  const response = await fetch("/api/sarvam/" + route, {
    method: "POST", body, signal: AbortSignal.any([signal, AbortSignal.timeout(24000)]),
    headers: typeof body === "string" ? { "Content-Type": "application/json" } : undefined,
  });
  if (!response.ok) throw new Error("Service unavailable");
  return response.json();
}

export function usageRows(entries: Usage[]) {
  return productKeys.map(product => {
    const rows = entries.filter(row => row.product === product);
    const live = rows.filter(row => row.mode === "live");
    const cached = rows.filter(row => row.mode === "cached").length;
    const ms = live.length ? Math.round(live.reduce((sum, row) => sum + row.ms, 0) / live.length) : null;
    const fallback = rows.length - live.length - cached;
    const counts = [live.length + " live", cached && cached + " cached", fallback && fallback + " local/offline"].filter(Boolean);
    return { name: products[product], detail: counts.join(" · "), ms };
  });
}

export const signed = (points: number) => (points >= 0 ? "+" : "") + points;
