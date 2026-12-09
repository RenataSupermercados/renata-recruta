import "server-only";
import { headers } from "next/headers";

/** IP do cliente (primeiro valor de x-forwarded-for, definido pelo provedor de hospedagem). */
export async function ipCliente(): Promise<string> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return h.get("x-real-ip") ?? "0.0.0.0";
}
