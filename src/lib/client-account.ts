import crypto from 'node:crypto';
import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  bookings,
  clientLoginTokens,
  clientSessions,
  clients,
  dogs,
} from '../db/schema.ts';
import type { ClientAccountConfig } from './types.ts';

/**
 * The client page: one email link signs a client in, and the browser keeps a
 * cookie for 60 days. The link is one use only. Only the hash of a link or a
 * session key is stored, so a copy of the database cannot sign anyone in.
 */
export const CLIENT_SESSION_COOKIE = 'fg_client_session';
export const LOGIN_TOKEN_PATTERN = /^[a-f0-9]{64}$/;
export const SESSION_DAYS = 60;

export const DEFAULT_CLIENT_ACCOUNT_CONFIG: ClientAccountConfig = {
  enabled: true,
  linkExpiryMinutes: 30,
  allowRebook: true,
};

/** Fills missing keys so an older settings row still has a usable shape. */
export function normalizeClientAccountConfig(raw: unknown): ClientAccountConfig {
  const value = (raw ?? {}) as Partial<ClientAccountConfig>;
  const minutes = Number(value.linkExpiryMinutes);
  return {
    enabled: value.enabled === undefined ? true : Boolean(value.enabled),
    // Five minutes is the shortest useful link. A day is the longest.
    linkExpiryMinutes: Number.isFinite(minutes)
      ? Math.min(24 * 60, Math.max(5, Math.round(minutes)))
      : 30,
    allowRebook: value.allowRebook === undefined ? true : Boolean(value.allowRebook),
  };
}

/** 32 random bytes as hex. Long enough that guessing is hopeless. */
export function newLoginToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** The stored form of a link or session key. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** True when a link has not been used and has not run out. */
export function tokenIsUsable(
  row: { usedAt: Date | null; expiresAt: Date },
  now: Date = new Date(),
): boolean {
  if (row.usedAt) return false;
  return row.expiresAt.getTime() > now.getTime();
}

/** True when a signed-in browser may still read the page. */
export function sessionIsUsable(row: { expiresAt: Date }, now: Date = new Date()): boolean {
  return row.expiresAt.getTime() > now.getTime();
}

export function loginTokenExpiry(
  minutes: number,
  now: Date = new Date(),
): Date {
  return new Date(now.getTime() + Math.max(5, minutes) * 60_000);
}

export function sessionExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60_000);
}

/** A link key travels in an email, so accept only the shape we make. */
export function isLoginTokenShape(token: string): boolean {
  return LOGIN_TOKEN_PATTERN.test(token.trim().toLowerCase());
}

export function cleanEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, 254);
}

/** Makes and stores a one-use sign-in link for one client. */
export async function createLoginToken(
  clientId: number,
  minutes: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = newLoginToken();
  const expiresAt = loginTokenExpiry(minutes);
  await db.insert(clientLoginTokens).values({
    clientId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

/**
 * Spends a link. Returns the client id, or null when the link is unknown,
 * used or too old. The used mark is written in the same step as the read, so
 * a second press cannot sign in again.
 */
export async function consumeLoginToken(token: string): Promise<number | null> {
  if (!isLoginTokenShape(token)) return null;
  const hash = hashToken(token);
  const [row] = await db
    .select()
    .from(clientLoginTokens)
    .where(and(eq(clientLoginTokens.tokenHash, hash), isNull(clientLoginTokens.usedAt)))
    .limit(1);
  if (!row || !tokenIsUsable(row)) return null;

  const marked = await db
    .update(clientLoginTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(clientLoginTokens.id, row.id), isNull(clientLoginTokens.usedAt)))
    .returning({ id: clientLoginTokens.id });
  if (marked.length === 0) return null;

  return row.clientId;
}

/** Starts a 60-day signed-in browser. */
export async function createSession(
  clientId: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = newLoginToken();
  const expiresAt = sessionExpiry();
  await db.insert(clientSessions).values({
    clientId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

/** Reads the cookie and returns the client id, or null. */
export async function readSession(token: string): Promise<number | null> {
  if (!isLoginTokenShape(token)) return null;
  const [row] = await db
    .select()
    .from(clientSessions)
    .where(eq(clientSessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!row || !sessionIsUsable(row)) return null;
  return row.clientId;
}

export async function revokeSession(token: string): Promise<void> {
  if (!isLoginTokenShape(token)) return;
  await db.delete(clientSessions).where(eq(clientSessions.tokenHash, hashToken(token)));
}

/** Removes old keys so the tables stay small. */
export async function pruneClientKeys(): Promise<void> {
  const now = new Date();
  await db.delete(clientSessions).where(lt(clientSessions.expiresAt, now));
  await db.delete(clientLoginTokens).where(lt(clientLoginTokens.expiresAt, now));
}

export interface ClientVisit {
  /** Short public code, for example FG-1042. */
  code: string;
  date: string;
  time: string;
  status: string;
  dogs: string;
  totalCents: number;
  amountPaidCents: number;
  amountAuthorizedCents: number;
  refundedCents: number;
  creditAppliedCents: number;
  paymentStatus: string;
  /** Private page for this one visit. Empty when the visit has no key yet. */
  managePath: string;
}

export interface ClientSummary {
  client: {
    id: number;
    fullName: string;
    email: string;
    phone: string;
  };
  dogs: Array<{
    id: number;
    name: string;
    breed: string;
    size: string;
    coatType: string;
    vaccinated: boolean;
    notes: string;
  }>;
  visits: ClientVisit[];
  totals: { paidCents: number; owedCents: number; refundedCents: number };
}

function dogNamesOf(items: unknown): string {
  const list = Array.isArray(items) ? (items as Array<{ dogName?: string }>) : [];
  const names = list.map((item) => item.dogName ?? '').filter(Boolean);
  return names.length > 0 ? names.join(' & ') : 'Visit';
}

/** Everything one signed-in client may see. */
export async function clientSummary(clientId: number): Promise<ClientSummary | null> {
  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.id, clientId))
    .limit(1);
  if (!client) return null;

  const [dogRows, bookingRows] = await Promise.all([
    db.select().from(dogs).where(eq(dogs.clientId, clientId)),
    db
      .select()
      .from(bookings)
      .where(eq(bookings.clientId, clientId))
      .orderBy(desc(bookings.appointmentDate), desc(bookings.appointmentTime)),
  ]);

  const visits: ClientVisit[] = bookingRows.map((booking) => ({
    code: booking.bookingCode,
    date: booking.appointmentDate,
    time: booking.appointmentTime,
    status: booking.status,
    dogs: dogNamesOf(booking.items),
    totalCents: booking.totalCents,
    amountPaidCents: booking.amountPaidCents,
    amountAuthorizedCents: booking.amountAuthorizedCents,
    refundedCents: booking.refundedCents,
    creditAppliedCents: booking.creditAppliedCents,
    paymentStatus: booking.paymentStatus,
    managePath: booking.manageToken ? `/booking/manage?t=${booking.manageToken}` : '',
  }));

  let paidCents = 0;
  let owedCents = 0;
  let refundedCents = 0;
  for (const visit of visits) {
    const live = visit.status !== 'cancelled';
    if (visit.paymentStatus === 'authorized' && live) {
      // A hold is not money taken, so it counts as owed, not paid.
      owedCents += Math.max(0, visit.totalCents - visit.amountPaidCents);
      continue;
    }
    paidCents += visit.amountPaidCents;
    refundedCents += visit.refundedCents;
    if (live) {
      owedCents += Math.max(
        0,
        visit.totalCents -
          visit.amountPaidCents -
          visit.amountAuthorizedCents -
          visit.creditAppliedCents,
      );
    }
  }

  return {
    client: {
      id: client.id,
      fullName: client.fullName,
      email: client.email,
      phone: client.phone,
    },
    dogs: dogRows.map((dog) => ({
      id: dog.id,
      name: dog.name,
      breed: dog.breed,
      size: dog.size,
      coatType: dog.coatType,
      vaccinated: dog.vaccinated,
      notes: dog.notes,
    })),
    visits,
    totals: { paidCents, owedCents, refundedCents },
  };
}

/** Finds the client for a sign-in request. */
export async function findClientByEmail(
  email: string,
): Promise<{ id: number; fullName: string; email: string } | null> {
  const clean = cleanEmail(email);
  if (!clean || !clean.includes('@')) return null;
  const [row] = await db
    .select({ id: clients.id, fullName: clients.fullName, email: clients.email })
    .from(clients)
    .where(eq(clients.email, clean))
    .limit(1);
  return row ?? null;
}

/** Reads one cookie from the request headers. */
export function readCookie(req: Request, name: string): string {
  const header = req.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}
