import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { authTokens, sessions, users } from '../src/db/schema.ts';
import { adminAuth } from '../src/lib/firebase-admin.ts';
import { AppError } from './errors.ts';

export const SESSION_COOKIE_NAME = 'mitro_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  emailVerified: boolean;
  authProvider: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
  sessionId?: number;
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function setSessionCookie(res: Response, rawToken: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  // Emit HttpOnly; Secure; SameSite=None; Partitioned directly for iframe compatibility
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`,
  );
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
  );
}

export async function createServerSession(userId: number, req: Request): Promise<string> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const ipAddress =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    null;
  const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 240) || null;

  await db.insert(sessions).values({
    userId,
    tokenHash,
    ipAddress,
    userAgent,
    expiresAt,
  });

  return rawToken;
}

export async function createAuthToken(
  userId: number,
  type: 'email_verify' | 'password_reset',
  ttlMinutes: number,
): Promise<string> {
  const raw = generateOpaqueToken();
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
  await db.insert(authTokens).values({
    userId,
    type,
    tokenHash,
    expiresAt,
  });
  return raw;
}

export function getAdminBootstrapEmail(): string {
  return (process.env['ADMIN_BOOTSTRAP_EMAIL'] || 'deshmukhomkar037@gmail.com').trim().toLowerCase();
}

export function verifyCsrfForCookieMutation(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (req.headers['x-requested-with'] === 'mitro-web') return true;

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function toAuthUser(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    phone: row.phone,
    role: row.role,
    emailVerified: row.emailVerified,
    authProvider: row.authProvider,
  };
}

export async function resolveUserFromRequest(req: AuthRequest): Promise<AuthUser | null> {
  // 1. Check Authorization Bearer token (Firebase ID token)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (idToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        const email = (decoded.email ?? '').trim().toLowerCase();
        if (email) {
          const isBootstrapAdmin = email === getAdminBootstrapEmail();
          const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (existing && !existing.isDeleted) {
            const [updated] = await db
              .update(users)
              .set({
                uid: existing.uid.startsWith('admin-seed:') ? decoded.uid : existing.uid,
                name: existing.name === 'mitro Admin' && decoded.name ? decoded.name : existing.name,
                emailVerified: true,
                emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
                role: isBootstrapAdmin ? 'admin' : existing.role,
                authProvider: existing.authProvider === 'local' ? 'local' : 'google',
                updatedAt: new Date(),
              })
              .where(eq(users.id, existing.id))
              .returning();
            return toAuthUser(updated);
          }

          if (!existing) {
            const [created] = await db
              .insert(users)
              .values({
                uid: decoded.uid,
                email,
                name: decoded.name?.trim() || email.split('@')[0],
                role: isBootstrapAdmin ? 'admin' : 'user',
                emailVerified: true,
                emailVerifiedAt: new Date(),
                authProvider: 'google',
              })
              .onConflictDoUpdate({
                target: users.email,
                set: { emailVerified: true, updatedAt: new Date() },
              })
              .returning();
            return toAuthUser(created);
          }
        }
      } catch {
        // Fall through to cookie check
      }
    }
  }

  // 2. Check HttpOnly session cookie
  const rawCookie = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof rawCookie === 'string' && rawCookie.length > 10) {
    const tokenHash = hashToken(rawCookie);
    const now = new Date();
    const [sessionRow] = await db
      .select({
        sessionId: sessions.id,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);

    if (sessionRow && !sessionRow.user.isDeleted) {
      req.sessionId = sessionRow.sessionId;
      return toAuthUser(sessionRow.user);
    }
  }

  return null;
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    req.authUser = (await resolveUserFromRequest(req)) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const usedCookieOnly = !req.headers.authorization && Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
    if (usedCookieOnly && !verifyCsrfForCookieMutation(req)) {
      throw new AppError(403, 'CSRF_REJECTED', 'Security check failed for this request. Refresh the page and try again.');
    }

    const user = await resolveUserFromRequest(req);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireVerifiedEmail(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'));
    return;
  }
  if (!req.authUser.emailVerified) {
    next(
      new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before placing an order. You can resend the link from the banner above.',
      ),
    );
    return;
  }
  next();
}

export function requireAdmin(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.authUser) {
    next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'));
    return;
  }
  if (req.authUser.role !== 'admin') {
    next(new AppError(403, 'FORBIDDEN', 'You do not have permission to access this area.'));
    return;
  }
  next();
}
