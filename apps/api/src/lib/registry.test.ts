import { describe, expect, it } from "vitest";
import { keccak256, toUtf8Bytes } from "ethers";
import { certUidOf, contractRegistry, docHashOf, studentHashOf } from "./registry";

const cert = { docHash: "0x" + "a".repeat(64), studentIdHash: "0x" + "b".repeat(64), issuer: "0x" + "1".repeat(40), issuedAt: 100n, revoked: false, revokedAt: 0n, ipfsCid: "bafy" };
const big = (_k: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);

function fakeContract(results: Record<string, unknown>) {
  const log: string[] = [];
  return {
    log,
    c: {
      getFunction(name: string) {
        return Object.assign(async (...a: unknown[]) => { log.push(`call:${name}:${a.length}`); return results[name]; }, {
          staticCall: async (...a: unknown[]) => { log.push(`static:${name}:${a.length}`); },
          estimateGas: async (...a: unknown[]) => { log.push(`gas:${name}:${a.length}`); return 1000n; },
          send: async (...a: unknown[]) => { log.push(`send:${name}:${JSON.stringify(a.at(-1), big)}`); return { hash: "0xh", wait: async () => null }; },
        });
      },
    },
  };
}

describe("registry wrapper", () => {
  it("maps verify results to a typed verdict", async () => {
    const { c } = fakeContract({ verify: [1n, cert] });
    expect(await contractRegistry(c as never).verify("0x" + "c".repeat(64))).toEqual({ status: 1, cert });
  });
  it("rejects an unknown status", async () => {
    const { c } = fakeContract({ verify: [7n, cert] });
    await expect(contractRegistry(c as never).verify("0x00")).rejects.toThrow("bad verify status");
  });
  it("issuePlan preflights with staticCall + estimateGas and sends with overrides last", async () => {
    const { c, log } = fakeContract({});
    const p = contractRegistry(c as never).issuePlan({ certUid: "0x1", docHash: "0x2", ipfsCid: "cid", issuer: "0x3", studentIdHash: "0x4" });
    expect(await p.preflight()).toBe(1000n);
    await p.send({ nonce: 5, gasLimit: 1200n });
    expect(log).toEqual(["static:issueCertificate:5", "gas:issueCertificate:5", 'send:issueCertificate:{"nonce":5,"gasLimit":"1200"}']);
  });
  it("issuerPlan picks approveIssuer / revokeIssuer", async () => {
    const { c, log } = fakeContract({});
    await contractRegistry(c as never).issuerPlan("0x3", false).preflight();
    expect(log[0]).toBe("static:revokeIssuer:1");
  });
  it("isApprovedIssuer reads the public mapping", async () => {
    const { c } = fakeContract({ approvedIssuers: true });
    expect(await contractRegistry(c as never).isApprovedIssuer("0x3")).toBe(true);
  });
});

describe("ids", () => {
  it("certUid = keccak256(utf8(uuid))", () => {
    expect(certUidOf("8d3b0c1e-0000-4000-8000-000000000001")).toBe(keccak256(toUtf8Bytes("8d3b0c1e-0000-4000-8000-000000000001")));
  });
  it("studentHash uses the uuid when known, a per-certificate placeholder otherwise - never the email", () => {
    expect(studentHashOf("u1", "c1")).toBe(keccak256(toUtf8Bytes("u1")));
    expect(studentHashOf(null, "c1")).toBe(keccak256(toUtf8Bytes("unclaimed:c1")));
  });
  it("docHashOf validates sha256 hex and adds 0x", () => {
    expect(docHashOf("ab".repeat(32))).toBe("0x" + "ab".repeat(32));
    expect(() => docHashOf("xyz")).toThrow("bad doc hash");
  });
});
