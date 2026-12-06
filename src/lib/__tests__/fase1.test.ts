import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  verifyPassword,
} from "@/lib/crypto";
import { signSessionToken, verifySessionToken } from "@/lib/session-token";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";

describe("validasi domain RentalPlus", () => {
  it("menerima nomor telepon berformat 08 dan menormalisasi spasi/strip", () => {
    expect(assertPhone08("0812-3456-7890")).toBe("081234567890");
    expect(assertPhone08("08561234567")).toBe("08561234567");
  });

  it("menolak nomor telepon selain format 08 tanpa fallback", () => {
    expect(() => assertPhone08("+628123456789")).toThrow();
    expect(() => assertPhone08("628123456789")).toThrow();
    expect(() => assertPhone08("07123456789")).toThrow();
    expect(() => assertPhone08("08123")).toThrow();
  });

  it("memvalidasi email, string wajib, dan bilangan bulat positif", () => {
    expect(assertValidEmail("User@Example.com")).toBe("user@example.com");
    expect(() => assertValidEmail("bukan-email")).toThrow();
    expect(() => assertNonEmpty("   ", "Nama")).toThrow();
    expect(assertPositiveInt("12", "Durasi")).toBe(12);
    expect(() => assertPositiveInt(0, "Durasi")).toThrow();
  });
});

describe("kripto dan token sesi admin", () => {
  it("melakukan hash dan verifikasi kata sandi dengan scrypt", async () => {
    const hash = await hashPassword("rahasia123");
    expect(await verifyPassword("rahasia123", hash)).toBe(true);
    expect(await verifyPassword("salah1234", hash)).toBe(false);
    await expect(hashPassword("pendek")).rejects.toThrow();
  });

  it("mengenkripsi dan mendekripsi secret menggunakan AES-256-GCM", () => {
    process.env.APP_ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const cipher = encryptSecret("AIzaSyTestKey123");
    expect(cipher).not.toContain("AIzaSyTestKey123");
    expect(decryptSecret(cipher)).toBe("AIzaSyTestKey123");
  });

  it("menandatangani dan memverifikasi token sesi HMAC", async () => {
    process.env.SESSION_SECRET =
      "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
    const token = await signSessionToken({
      userId: 1,
      username: "admin",
      displayName: "Admin",
    });
    const verified = await verifySessionToken(token);
    expect(verified?.userId).toBe(1);
    expect(verified?.username).toBe("admin");

    const tampered = `${token.slice(0, -2)}xx`;
    expect(await verifySessionToken(tampered)).toBeNull();
  });
});
