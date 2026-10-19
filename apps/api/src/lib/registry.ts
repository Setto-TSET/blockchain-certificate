import { type Contract, keccak256, toUtf8Bytes } from "ethers";
import { registry, type TxLike, type TxPlan } from "./chain";

export type ChainCert = { docHash: string; studentIdHash: string; issuer: string; issuedAt: bigint; revoked: boolean; revokedAt: bigint; ipfsCid: string };
export type Verdict = { status: 0 | 1 | 2; cert: ChainCert };
export type IssueArgs = { certUid: string; docHash: string; ipfsCid: string; issuer: string; studentIdHash: string };
export type Registry = {
  verify(certUid: string): Promise<Verdict>;
  verifyByHash(docHash: string): Promise<Verdict>;
  isApprovedIssuer(addr: string): Promise<boolean>;
  issuePlan(a: IssueArgs): TxPlan;
  revokePlan(certUid: string): TxPlan;
  issuerPlan(addr: string, approve: boolean): TxPlan;
};

export const certUidOf = (certId: string) => keccak256(toUtf8Bytes(certId));
// D-020: recipients without an account get a per-certificate placeholder; emails are never hashed on-chain.
export const studentHashOf = (studentId: string | null, certId: string) => keccak256(toUtf8Bytes(studentId ?? `unclaimed:${certId}`));
export function docHashOf(sha256hex: string): string {
  if (!/^[0-9a-f]{64}$/.test(sha256hex)) throw new Error("bad doc hash");
  return `0x${sha256hex}`;
}

type Method = {
  (...a: unknown[]): Promise<unknown>;
  staticCall(...a: unknown[]): Promise<unknown>;
  estimateGas(...a: unknown[]): Promise<bigint>;
  send(...a: unknown[]): Promise<TxLike>;
};

function verdict(raw: unknown): Verdict {
  const [s, c] = raw as [bigint, ChainCert];
  const status = Number(s);
  if (status !== 0 && status !== 1 && status !== 2) throw new Error("bad verify status");
  return {
    status,
    cert: { docHash: c.docHash, studentIdHash: c.studentIdHash, issuer: c.issuer, issuedAt: c.issuedAt, revoked: c.revoked, revokedAt: c.revokedAt, ipfsCid: c.ipfsCid },
  };
}

export function contractRegistry(c: Pick<Contract, "getFunction"> = registry()): Registry {
  const m = (name: string) => c.getFunction(name) as unknown as Method;
  const plan = (name: string, args: unknown[]): TxPlan => ({
    preflight: async () => {
      await m(name).staticCall(...args);
      return m(name).estimateGas(...args);
    },
    send: (o) => m(name).send(...args, o),
  });
  return {
    verify: async (uid) => verdict(await m("verify")(uid)),
    verifyByHash: async (h) => verdict(await m("verifyByHash")(h)),
    isApprovedIssuer: async (a) => (await m("approvedIssuers")(a)) === true,
    issuePlan: (a) => plan("issueCertificate", [a.certUid, a.docHash, a.ipfsCid, a.issuer, a.studentIdHash]),
    revokePlan: (uid) => plan("revokeCertificate", [uid]),
    issuerPlan: (addr, approve) => plan(approve ? "approveIssuer" : "revokeIssuer", [addr]),
  };
}
