import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { need } from "./env";

// Custodial wallet keys (PROJECT_PLAN §10.3): AES-256-GCM, random 96-bit IV per value.
function key(): Buffer {
  const hex = need("WALLET_ENC_KEY");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("WALLET_ENC_KEY must be 32 bytes hex");
  return Buffer.from(hex, "hex");
}

export function encryptPK(pk: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(pk, "utf8"), c.final()]);
  return ["v1", iv.toString("hex"), ct.toString("hex"), c.getAuthTag().toString("hex")].join(":");
}

export function decryptPK(enc: string): string {
  const [v, iv, ct, tag] = enc.split(":");
  if (v !== "v1" || !iv || !ct || !tag) throw new Error("bad ciphertext");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "hex"));
  d.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([d.update(Buffer.from(ct, "hex")), d.final()]).toString("utf8");
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
