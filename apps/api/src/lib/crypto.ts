import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { need } from "./env";

// Custodial wallet keys (PROJECT_PLAN §10.3): AES-256-GCM, random 96-bit IV per value.
const TAG_LEN = 16;
const AAD = Buffer.from("v1"); // binds the format version to the ciphertext
const HEX_IV = /^[0-9a-f]{24}$/;
const HEX_TAG = /^[0-9a-f]{32}$/;
const HEX_CT = /^(?:[0-9a-f]{2})+$/;

function key(): Buffer {
  const hex = need("WALLET_ENC_KEY");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("WALLET_ENC_KEY must be 32 bytes hex");
  return Buffer.from(hex, "hex");
}

export function encryptPK(pk: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv, { authTagLength: TAG_LEN });
  c.setAAD(AAD);
  const ct = Buffer.concat([c.update(pk, "utf8"), c.final()]);
  return ["v1", iv.toString("hex"), ct.toString("hex"), c.getAuthTag().toString("hex")].join(":");
}

export function decryptPK(enc: string): string {
  const parts = enc.split(":");
  if (parts.length !== 4) throw new Error("bad ciphertext");
  const [v = "", iv = "", ct = "", tag = ""] = parts;
  if (v !== "v1" || !HEX_IV.test(iv) || !HEX_TAG.test(tag) || !HEX_CT.test(ct)) {
    throw new Error("bad ciphertext");
  }
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "hex"), { authTagLength: TAG_LEN });
  d.setAAD(AAD);
  d.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([d.update(Buffer.from(ct, "hex")), d.final()]).toString("utf8");
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
