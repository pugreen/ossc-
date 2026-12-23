import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'budget_staff_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Pre-computed salted scrypt hash for default admin staff account (no plaintext credential stored)
export const DEFAULT_ADMIN_HASH =
  'scrypt$602264145c5badabd76f9c00e20d4e45$f2937abc151956631f680d9a24b2f639a28fdb5257c061cf6146af9a35fe7a1d8a92acfaa204b2569100e42fd9d895f66ae84d7d3335cd577492e93679fe855a';

export interface SessionPayload {
  uid: number;
  username: string;
  display_name: string;
  role: 'admin' | 'staff';
  exp: number;
}

export function generateSessionSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createSessionToken(user: Omit<SessionPayload, 'exp'>, secret: string): string {
  const payload: SessionPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined, secret: string): SessionPayload | null {
  if (!token || !secret) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'number' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token: string, isHttps: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export const DELETE_COOLDOWN_SECONDS = 180; // 3 minutes
export const DELETE_TICKET_TTL_SECONDS = 15 * 60; // valid for 15 minutes after issue

export interface DeleteFiscalYearTicket {
  year_be: number;
  uid: number;
  issued_at: number; // unix seconds
  unlock_at: number; // unix seconds (issued_at + 180)
  exp: number; // unix seconds
}

export function createDeleteFiscalYearTicket(
  yearBe: number,
  uid: number,
  secret: string,
  cooldownSeconds = DELETE_COOLDOWN_SECONDS
): { token: string; payload: DeleteFiscalYearTicket } {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: DeleteFiscalYearTicket = {
    year_be: yearBe,
    uid,
    issued_at: nowSec,
    unlock_at: nowSec + cooldownSeconds,
    exp: nowSec + DELETE_TICKET_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`del_fy:${encoded}`).digest('base64url');
  return { token: `${encoded}.${sig}`, payload };
}

export function verifyDeleteFiscalYearTicket(
  token: string | null | undefined,
  secret: string
): DeleteFiscalYearTicket | null {
  if (!token || !secret) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(`del_fy:${encoded}`).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DeleteFiscalYearTicket;
    if (!parsed || typeof parsed.year_be !== 'number' || typeof parsed.unlock_at !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildClearSessionCookie(isHttps: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}
