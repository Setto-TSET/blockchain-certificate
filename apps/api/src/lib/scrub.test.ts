import { afterEach, describe, expect, it, vi } from "vitest";
import { scrub } from "./scrub";

describe("scrub", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("removes secret env values (with and without 0x), RPC URLs, JWTs and Supabase secret keys", () => {
    const pk = "0x" + "ab".repeat(32);
    vi.stubEnv("SYSTEM_WALLET_PRIVATE_KEY", pk);
    vi.stubEnv("PINATA_JWT", "pinata-secret-value");
    const msg = [
      `key ${pk} raw ${pk.slice(2)}`,
      "pinata-secret-value",
      "https://eth-sepolia.g.alchemy.com/v2/abcdefghijklmnopqrstuv",
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl",
      "sb_secret_abc123",
    ].join(" | ");
    const out = scrub(msg);
    for (const leak of [pk.slice(2), "pinata-secret-value", "alchemy.com", "eyJhbGci", "sb_secret_abc123"]) expect(out).not.toContain(leak);
  });

  it("keeps public tx hashes and caps length", () => {
    const tx = "0x" + "1".repeat(64);
    expect(scrub(`sent ${tx}`)).toContain(tx);
    expect(scrub("x".repeat(2000))).toHaveLength(500);
  });
});
