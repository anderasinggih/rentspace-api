import "server-only";
import crypto from "node:crypto";

export function isValidBotSecret(received: string | null): boolean {
  const expected = process.env.WA_BOT_SECRET?.trim() ?? "";
  if (!expected || !received) {
    return false;
  }
  const a = Buffer.from(received.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
