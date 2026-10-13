import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pinFile } from "./pinata";

beforeEach(() => vi.stubEnv("PINATA_JWT", "jwt-secret"));
afterEach(() => vi.unstubAllEnvs());

describe("pinFile", () => {
  it("posts the file with the bearer token and returns the CID", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ IpfsHash: "bafyCID" }));
    }) as unknown as typeof fetch;
    expect(await pinFile(new Uint8Array([1, 2, 3]), "a.pdf", f)).toBe("bafyCID");
    expect(calls[0]!.url).toBe("https://api.pinata.cloud/pinning/pinFileToIPFS");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer jwt-secret");
    expect(calls[0]!.init.body).toBeInstanceOf(FormData);
    expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal);
  });
  it("throws without leaking the response body or token", async () => {
    const f = (async () => new Response("echo jwt-secret", { status: 401 })) as unknown as typeof fetch;
    const p = pinFile(new Uint8Array([1]), "a.pdf", f);
    await expect(p).rejects.toThrow("pinata 401");
    await expect(p).rejects.toSatisfy((e: Error) => !String(e).includes("jwt-secret"));
  });
  it("throws when the response has no CID", async () => {
    const f = (async () => new Response(JSON.stringify({}))) as unknown as typeof fetch;
    await expect(pinFile(new Uint8Array([1]), "a.pdf", f)).rejects.toThrow("pinata: no IpfsHash");
  });
});
