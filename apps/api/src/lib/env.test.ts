import { afterEach, describe, expect, it, vi } from "vitest";
import { need } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("need", () => {
  it("returns the value", () => {
    vi.stubEnv("X_TEST", "v");
    expect(need("X_TEST")).toBe("v");
  });
  it("throws with the name only (never a value)", () => {
    vi.stubEnv("X_TEST", "");
    expect(() => need("X_TEST")).toThrow("missing env X_TEST");
  });
});
