import { configured, json, PRODUCTS } from "@/lib/server/sarvam";

export const dynamic = "force-dynamic";

export function GET() {
  return json({ configured: configured(), products: PRODUCTS });
}
