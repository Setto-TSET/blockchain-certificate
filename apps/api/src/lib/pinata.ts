import { need } from "./env";

/** Pin a certificate PDF to IPFS via Pinata; returns the CID. Errors never include the body (it may echo secrets). */
export async function pinFile(bytes: Uint8Array, filename: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const fd = new FormData();
  fd.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), filename);
  const res = await fetchFn("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { authorization: `Bearer ${need("PINATA_JWT")}` },
    body: fd,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`pinata ${res.status}`);
  const body = (await res.json().catch(() => ({}))) as { IpfsHash?: unknown };
  if (typeof body.IpfsHash !== "string" || body.IpfsHash.length === 0) throw new Error("pinata: no IpfsHash");
  return body.IpfsHash;
}
