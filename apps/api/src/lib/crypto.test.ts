import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptPK, encryptPK, sha256Hex } from "./crypto";

const KEY = "11".repeat(32);
const PK = "0x" + "ab".repeat(32);

beforeEach(() => vi.stubEnv("WALLET_ENC_KEY", KEY));
afterEach(() => vi.unstubAllEnvs());

describe("encryptPK / decryptPK", () => {
  it("round-trips", () => {
    expect(decryptPK(encryptPK(PK))).toBe(PK);
  });
  it("uses a fresh IV each time", () => {
    expect(encryptPK(PK)).not.toBe(encryptPK(PK));
  });
  it("never contains the plaintext", () => {
    expect(encryptPK(PK)).not.toContain("ab".repeat(32));
  });
  it("rejects tampered ciphertext", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    const flipped = (ct!.startsWith("0") ? "1" : "0") + ct!.slice(1);
    expect(() => decryptPK([v, iv, flipped, tag].join(":"))).toThrow();
  });
  it("rejects a different key", () => {
    const enc = encryptPK(PK);
    vi.stubEnv("WALLET_ENC_KEY", "22".repeat(32));
    expect(() => decryptPK(enc)).toThrow();
  });
  it("rejects a malformed key without echoing it", () => {
    vi.stubEnv("WALLET_ENC_KEY", "not-hex-secret");
    expect(() => encryptPK(PK)).toThrow("WALLET_ENC_KEY must be 32 bytes hex");
    try { encryptPK(PK); } catch (e) { expect(String(e)).not.toContain("not-hex-secret"); }
  });
  it("rejects malformed input", () => {
    expect(() => decryptPK("garbage")).toThrow("bad ciphertext");
  });
  it("rejects a tampered tag", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    const flipped = (tag!.startsWith("0") ? "1" : "0") + tag!.slice(1);
    expect(() => decryptPK([v, iv, ct, flipped].join(":"))).toThrow();
  });
  it("rejects a tampered IV", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    const flipped = (iv!.startsWith("0") ? "1" : "0") + iv!.slice(1);
    expect(() => decryptPK([v, flipped, ct, tag].join(":"))).toThrow();
  });
  it("rejects a truncated tag with bad ciphertext", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    expect(() => decryptPK([v, iv, ct, tag!.slice(0, 8)].join(":"))).toThrow("bad ciphertext");
  });
  it("rejects odd-length or non-hex ciphertext", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    expect(() => decryptPK([v, iv, ct! + "a", tag].join(":"))).toThrow("bad ciphertext");
    expect(() => decryptPK([v, iv, "zz" + ct!.slice(2), tag].join(":"))).toThrow("bad ciphertext");
  });
  it("rejects a wrong segment count", () => {
    const enc = encryptPK(PK);
    expect(() => decryptPK(enc + ":00")).toThrow("bad ciphertext");
  });
  it("rejects uppercase hex IV", () => {
    const [v, iv, ct, tag] = encryptPK(PK).split(":");
    expect(() => decryptPK([v, iv!.toUpperCase(), ct, tag].join(":"))).toThrow("bad ciphertext");
  });
});

describe("sha256Hex", () => {
  it("matches the NIST vector for 'abc'", () => {
    expect(sha256Hex(new TextEncoder().encode("abc")))
      .toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
