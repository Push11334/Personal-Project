import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { codeAt, newSecret, verifyCode } from "./totp";

// RFC 6238 test vector: secret "12345678901234567890" in base32, SHA-1.
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(codeAt(RFC_SECRET, 59_000)).toBe("287082");
    expect(codeAt(RFC_SECRET, 1_111_111_109_000)).toBe("081804");
    expect(codeAt(RFC_SECRET, 2_000_000_000_000)).toBe("279037");
  });
  it("accepts the current code and rejects wrong ones", () => {
    const s = newSecret();
    const now = Date.now();
    expect(verifyCode(s, codeAt(s, now), now)).toBe(true);
    expect(verifyCode(s, codeAt(s, now - 30_000), now)).toBe(true);
    expect(verifyCode(s, codeAt(s, now - 120_000), now)).toBe(false);
    expect(verifyCode(s, "12345", now)).toBe(false);
  });
});
