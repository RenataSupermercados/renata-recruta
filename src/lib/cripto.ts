import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

export function sha256Hex(dados: Uint8Array | string): string {
  return createHash("sha256").update(dados).digest("hex");
}

/** Token secreto para links enviados ao candidato. Só o hash é gravado no banco. */
export function gerarToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256Hex(token) };
}

export function hashToken(token: string): string {
  return sha256Hex(token);
}

/** IP pseudonimizado (HMAC) para registro de base legal e limite de taxa. */
export function hashIp(ip: string): string {
  return createHmac("sha256", env().SEGREDO_HASH).update(ip).digest("hex").slice(0, 32);
}
