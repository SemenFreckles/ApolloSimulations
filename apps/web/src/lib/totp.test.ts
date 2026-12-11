import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hashRecoveryCode, newRecoveryCodes, newTotpSecret, openSecret, sealSecret, totpCode, totpUri, totpValid } from "./totp";

describe("TOTP (admin two-step sign-in)", () => {
  // RFC 6238 appendix B, SHA-1, secret "12345678901234567890", truncated to six digits.
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC 6238 test vectors", () => {
    expect(totpCode(secret, 59_000)).toBe("287082");
    expect(totpCode(secret, 1111111109_000)).toBe("081804");
    expect(totpCode(secret, 1234567890_000)).toBe("005924");
    expect(totpCode(secret, 20000000000_000)).toBe("353130");
  });
  it("accepts the neighbouring 30-second windows and nothing else", () => {
    const at = 1234567890_000;
    expect(totpValid(secret, "005924", at)).toBe(true);
    expect(totpValid(secret, "005 924", at + 30_000)).toBe(true);
    expect(totpValid(secret, "005924", at - 30_000)).toBe(true);
    expect(totpValid(secret, "005924", at + 90_000)).toBe(false);
    expect(totpValid(secret, "000000", at)).toBe(false);
    expect(totpValid(secret, "", at)).toBe(false);
    expect(totpValid(secret, "0059245", at)).toBe(false);
  });
  it("round-trips base32 and encrypts the stored secret", () => {
    const s = newTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(s))).toBe(s);
    process.env.AUTH_SECRET = "one";
    const sealed = sealSecret(s);
    expect(sealed).not.toContain(s);
    expect(openSecret(sealed)).toBe(s);
    process.env.AUTH_SECRET = "two";
    expect(openSecret(sealed)).toBeNull();
    expect(totpUri(s, "a@b.c", "APOLLO Simulations")).toBe(`otpauth://totp/APOLLO%20Simulations:a%40b.c?secret=${s}&issuer=APOLLO%20Simulations&algorithm=SHA1&digits=6&period=30`);
  });
  it("recovery codes are unique and hashed without regard to case or dashes", () => {
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^[a-z2-7]{4}-[a-z2-7]{4}$/);
    expect(hashRecoveryCode(codes[0]!.toUpperCase().replace("-", " "))).toBe(hashRecoveryCode(codes[0]!));
  });
});
