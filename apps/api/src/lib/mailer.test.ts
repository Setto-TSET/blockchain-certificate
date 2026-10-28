import { afterEach, describe, expect, it, vi } from "vitest";
import { sendMail } from "./mailer";

const m = { to: "a@x.test", subject: "s", html: "<p>h</p>", text: "h" };

describe("sendMail", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("does nothing without RESEND_API_KEY / EMAIL_FROM", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await sendMail(m)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it("posts to Resend with the key and sender", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "CertChain <no-reply@x.test>");
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect(await sendMail(m)).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(init.body as string)).toMatchObject({ from: "CertChain <no-reply@x.test>", to: ["a@x.test"], subject: "s" });
  });
  it("returns false on HTTP errors and network errors, logging no body or address", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "x@x.test");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("a@x.test is invalid", { status: 422 })));
    expect(await sendMail(m)).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("connect a@x.test"); }));
    expect(await sendMail(m)).toBe(false);
    expect(JSON.stringify(err.mock.calls)).not.toContain("a@x.test");
  });
});
