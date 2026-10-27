import { describe, expect, it } from "vitest";
import { testOtp, type TestOtpDeps } from "./testOtp";

const TOKENS = { access_token: "a", refresh_token: "r" };

function deps(over: Partial<TestOtpDeps> = {}) {
  const minted: string[] = [];
  const d: TestOtpDeps = {
    enabled: true,
    emailOf: async () => "Platform1@certchain.test",
    codeSession: async (email) => { minted.push(email); return TOKENS; },
    ...over,
  };
  return { d, minted };
}

describe("testOtp", () => {
  it("mints a code session for a signed-in test account", async () => {
    const t = deps();
    await expect(testOtp("tok", t.d)).resolves.toEqual(TOKENS);
    expect(t.minted).toEqual(["platform1@certchain.test"]);
  });
  it("is invisible when TEST_OTP_BYPASS is off", async () => {
    const t = deps({ enabled: false });
    await expect(testOtp("tok", t.d)).rejects.toMatchObject({ status: 404 });
    expect(t.minted).toEqual([]);
  });
  it("refuses real accounts and look-alike domains", async () => {
    for (const email of ["boss@gmail.com", "x@certchain.test.evil.com", "x@notcertchain.test.co"]) {
      const t = deps({ emailOf: async () => email });
      await expect(testOtp("tok", t.d)).rejects.toMatchObject({ status: 403, code: "forbidden" });
      expect(t.minted).toEqual([]);
    }
  });
  it("needs a valid session", async () => {
    await expect(testOtp("bad", deps({ emailOf: async () => null }).d)).rejects.toMatchObject({ status: 401 });
  });
});
