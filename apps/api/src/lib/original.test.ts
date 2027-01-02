import { beforeAll, describe, expect, it, vi } from "vitest";
import { certificateLink, openOriginal, TICKET_SEC, ticketFor } from "./original";
import { fakeStore } from "./testing";

const HASH = "ab".repeat(32);
const now = new Date("2027-01-02T00:00:00Z");
const bytes = new Uint8Array([1, 2, 3]);
beforeAll(() => { vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "k".repeat(40)); });

const store = (file_url: string | null, file: Uint8Array | null = bytes) =>
  fakeStore({ publicCert: async () => ({ file_url }) as never, download: async () => file });
const open = (ticket: string, o: { doc_hash?: string; at?: Date; s?: ReturnType<typeof store> } = {}) =>
  openOriginal({ doc_hash: o.doc_hash ?? HASH, ticket }, { store: o.s ?? store("i1/a.pdf"), now: () => o.at ?? now });

describe("openOriginal", () => {
  it("gives the stored file to whoever holds a ticket from a check", async () => {
    await expect(open(ticketFor(HASH, now))).resolves.toEqual(bytes);
  });
  it("refuses a ticket that ran out, was changed or belongs to another certificate", async () => {
    const t = ticketFor(HASH, now);
    const [exp, mac] = t.split(".") as [string, string];
    const late = new Date(now.getTime() + (TICKET_SEC + 1) * 1000);
    for (const p of [open(t, { at: late }), open(`${Number(exp) + 9999}.${mac}`), open(`${exp}.x`), open("x"), open(t, { doc_hash: "cd".repeat(32) })])
      await expect(p).rejects.toMatchObject({ status: 403, code: "ticket_invalid" });
  });
  it("a file put in the trash or missing after the check is gone", async () => {
    await expect(open(ticketFor(HASH, now), { s: store(null) })).rejects.toMatchObject({ status: 404 });
    await expect(open(ticketFor(HASH, now), { s: store("i1/a.pdf", null) })).rejects.toMatchObject({ status: 404 });
  });
});

describe("certificateLink", () => {
  const caller = (row: { file_url: string | null } | null, seen: unknown[][] = []) => {
    const q = { select: () => q, eq: (...a: unknown[]) => { seen.push(["eq", ...a]); return q; }, is: (...a: unknown[]) => { seen.push(["is", ...a]); return q; }, maybeSingle: async () => ({ data: row, error: null }) };
    return { from: () => q } as never;
  };
  const files = { storage: { from: (bucket: string) => ({ createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://signed/${bucket}/${p}` }, error: null }) }) } } as never;

  it("signs the file of a certificate the caller can read, unless it is in the trash", async () => {
    const seen: unknown[][] = [];
    await expect(certificateLink("c1", caller({ file_url: "i1/c1.pdf" }, seen), files)).resolves.toBe("https://signed/certificates/i1/c1.pdf");
    expect(seen).toEqual([["eq", "id", "c1"], ["is", "file_deleted_at", null]]);
  });
  it("says not found when row level security hides the certificate", async () => {
    await expect(certificateLink("c1", caller(null), files)).rejects.toMatchObject({ status: 404 });
  });
});
