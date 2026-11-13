import crypto from 'node:crypto';
import os from 'node:os';

// Phone pairing for Crew running on a PC: the PC shows a 6-digit code, the phone enters it once and
// gets its own sign-in token. Codes are single-use and expire after an hour.

const TTL_MS = 60 * 60 * 1000;
let current: { code: string; userId: string; expiresAt: number } | null = null;

export function newPairingCode(userId: string) {
  current = { code: String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'), userId, expiresAt: Date.now() + TTL_MS };
  return { code: current.code, expiresAt: current.expiresAt };
}

/** The user a code belongs to, if it's right and still valid; the code is used up either way on success. */
export function redeemPairingCode(code: string): string | null {
  if (!current || Date.now() > current.expiresAt) return null;
  const a = Buffer.from(current.code);
  const b = Buffer.from(String(code).trim());
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const userId = current.userId;
  current = null;
  return userId;
}

/** This PC's addresses on the local network, for the phone to connect to. */
export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address);
  }
  return out;
}
