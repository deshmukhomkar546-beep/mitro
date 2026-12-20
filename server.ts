import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express, { type Request, type Response } from 'express';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  addresses,
  authTokens,
  cartItems,
  categories,
  contactMessages,
  coupons,
  emailOutbox,
  feedback,
  newsletterSubscribers,
  orderItems,
  orders,
  products,
  reviews,
  sessions,
  users,
  wishlistItems,
} from './src/db/schema.ts';
import {
  addressSchema,
  adminOrderStatusSchema,
  adminProductSchema,
  cartAddSchema,
  cartUpdateSchema,
  checkoutSchema,
  contactSchema,
  couponValidateSchema,
  deleteAccountSchema,
  feedbackSchema,
  forgotPasswordSchema,
  loginSchema,
  newsletterSchema,
  pincodeSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
  reviewSchema,
} from './src/shared/validation.ts';
import {
  clearSessionCookie,
  createAuthToken,
  createServerSession,
  getAdminBootstrapEmail,
  hashToken,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireVerifiedEmail,
  resolveUserFromRequest,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type AuthRequest,
} from './server/auth.ts';
import { listCategories, listProducts, searchSuggestions } from './server/catalog-service.ts';
import { sendEmail } from './server/email.ts';
import { AppError, attachRequestId, errorHandler, mapZodFieldErrors } from './server/errors.ts';
import { createRateLimit, getRateLimitConfig } from './server/rateLimit.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

function getAppBaseUrl(req: Request): string {
  const configured = process.env['APP_URL'];
  if (configured && /^https?:\/\//.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function parseOrThrow<T>(schema: { safeParse: (d: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = mapZodFieldErrors(parsed.error.issues);
    const firstMessage = Object.values(fieldErrors)[0] ?? 'Please review the highlighted fields.';
    throw new AppError(400, 'VALIDATION_ERROR', firstMessage, { fieldErrors });
  }
  return parsed.data;
}

function getVariantStock(product: typeof products.$inferSelect, color: string, size: string): number {
  const key = `${color}::${size}`;
  const map = product.stockByVariant ?? {};
  if (key in map) return Math.max(0, Number(map[key] ?? 0));
  return product.totalStock > 0 ? Math.max(1, Math.floor(product.totalStock / Math.max(1, product.colors.length * product.sizes.length))) : 0;
}

async function calculateCouponDiscount(code: string | undefined, subtotalInr: number): Promise<{ discountInr: number; couponCode: string | null }> {
  if (!code) return { discountInr: 0, couponCode: null };
  const normalized = code.trim().toUpperCase();
  if (!normalized) return { discountInr: 0, couponCode: null };

  const [coupon] = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, normalized), eq(coupons.isActive, true)))
    .limit(1);

  if (!coupon) {
    throw new AppError(400, 'INVALID_COUPON', `Coupon "${normalized}" isn't valid or has expired.`);
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    throw new AppError(400, 'COUPON_EXPIRED', `Coupon "${normalized}" has expired.`);
  }
  if (subtotalInr < coupon.minOrderInr) {
    throw new AppError(
      400,
      'COUPON_MIN_ORDER',
      `Add ₹${(coupon.minOrderInr - subtotalInr).toLocaleString('en-IN')} more to use ${normalized}.`,
    );
  }

  let discount =
    coupon.discountType === 'percent'
      ? Math.round((subtotalInr * coupon.discountValue) / 100)
      : coupon.discountValue;

  if (coupon.maxDiscountInr && discount > coupon.maxDiscountInr) {
    discount = coupon.maxDiscountInr;
  }
  discount = Math.min(discount, subtotalInr);
  return { discountInr: discount, couponCode: coupon.code };
}

async function getCartSummary(userId: number) {
  const rows = await db
    .select({
      cartItem: cartItems,
      product: products,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(desc(cartItems.updatedAt));

  const items = rows.map(({ cartItem, product }) => ({
    id: cartItem.id,
    productId: product.id,
    size: cartItem.size,
    color: cartItem.color,
    quantity: cartItem.quantity,
    availableStock: getVariantStock(product, cartItem.color, cartItem.size),
    product: {
      id: product.id,
      slug: product.slug,
      name: product.name,
      brand: product.brand,
      priceInr: product.priceInr,
      compareAtInr: product.compareAtInr,
      silhouette: product.silhouette,
      primaryImage: product.primaryImage,
      imageAlt: product.imageAlt,
      colors: product.colors,
    },
  }));

  const subtotalInr = items.reduce((sum, item) => sum + item.product.priceInr * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const standardShippingInr = subtotalInr === 0 || subtotalInr >= 2500 ? 0 : 149;

  return {
    items,
    itemCount,
    subtotalInr,
    shippingEstimateInr: standardShippingInr,
    freeShippingThresholdInr: 2500,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(attachRequestId);
  app.use(cookieParser());
  app.use(express.json({ limit: '512kb' }));

  // Rate limiters
  const generalLimiter = createRateLimit({
    name: 'api',
    max: getRateLimitConfig('RATE_LIMIT_API_MAX', 100),
    windowSeconds: 60,
  });
  const loginLimiter = createRateLimit({
    name: 'login',
    max: getRateLimitConfig('RATE_LIMIT_LOGIN_MAX', 5),
    windowSeconds: 15 * 60,
    keyGenerator: (req) => {
      const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      return `${ip}:${email}`;
    },
    message: 'Too many sign-in attempts. Please wait a bit before trying again.',
  });
  const registerLimiter = createRateLimit({
    name: 'register',
    max: getRateLimitConfig('RATE_LIMIT_REGISTER_MAX', 5),
    windowSeconds: 60 * 60,
  });
  const resetLimiter = createRateLimit({
    name: 'reset',
    max: getRateLimitConfig('RATE_LIMIT_RESET_MAX', 3),
    windowSeconds: 60 * 60,
    keyGenerator: (req) => {
      const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      return `${ip}:${email}`;
    },
  });
  const feedbackLimiter = createRateLimit({
    name: 'feedback',
    max: getRateLimitConfig('RATE_LIMIT_FEEDBACK_MAX', 5),
    windowSeconds: 60 * 60,
  });
  const checkoutLimiter = createRateLimit({
    name: 'checkout',
    max: getRateLimitConfig('RATE_LIMIT_CHECKOUT_MAX', 10),
    windowSeconds: 60,
    keyGenerator: (req) => String((req as AuthRequest).authUser?.id ?? req.socket.remoteAddress ?? 'anon'),
  });
  const adminLimiter = createRateLimit({
    name: 'admin',
    max: 60,
    windowSeconds: 60,
    keyGenerator: (req) => String((req as AuthRequest).authUser?.id ?? req.socket.remoteAddress ?? 'anon'),
  });

  app.use('/api', generalLimiter);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'mitro' });
  });

  // --- SEO: sitemap.xml & robots.txt ---
  app.get('/robots.txt', (req, res) => {
    const base = getAppBaseUrl(req);
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nSitemap: ${base}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const base = getAppBaseUrl(req);
      const cats = await listCategories();
      const prods = await db
        .select({ slug: products.slug, updatedAt: products.updatedAt })
        .from(products)
        .where(eq(products.isActive, true));
      const staticPaths = ['', '/about', '/contact', '/faq', '/shipping-returns', '/privacy', '/terms', '/sale'];
      const urls = [
        ...staticPaths.map((p) => `<url><loc>${base}${p}</loc></url>`),
        ...cats.map((c) => `<url><loc>${base}/${c.slug}</loc></url>`),
        ...prods.map((p) => `<url><loc>${base}/product/${p.slug}</loc><lastmod>${p.updatedAt.toISOString().split('T')[0]}</lastmod></url>`),
      ];
      res
        .type('application/xml')
        .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
    } catch (err) {
      next(err);
    }
  });

  // --- AUTH ---
  app.get('/api/auth/me', optionalAuth, async (req: AuthRequest, res, next) => {
    try {
      if (!req.authUser) {
        res.json({ user: null, cartCount: 0, wishlistIds: [] });
        return;
      }
      const cart = await getCartSummary(req.authUser.id);
      const wishes = await db
        .select({ productId: wishlistItems.productId })
        .from(wishlistItems)
        .where(eq(wishlistItems.userId, req.authUser.id));

      res.json({
        user: req.authUser,
        cartCount: cart.itemCount,
        wishlistIds: wishes.map((w) => w.productId),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/register', registerLimiter, async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(registerSchema, req.body);
      if (data.honeypot) {
        throw new AppError(400, 'SPAM_DETECTED', 'Unable to process registration.');
      }

      const [existing] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
      if (existing && !existing.isDeleted) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists. Try signing in or resetting your password.');
      }

      const passwordHash = await bcrypt.hash(data.password, 12);
      const isBootstrapAdmin = data.email === getAdminBootstrapEmail() && !existing;

      const [user] = await db
        .insert(users)
        .values({
          uid: `local:${crypto.randomUUID()}`,
          email: data.email,
          name: data.name,
          phone: data.phone || null,
          passwordHash,
          role: isBootstrapAdmin ? 'admin' : 'user',
          emailVerified: false,
          authProvider: 'local',
        })
        .returning();

      const verifyToken = await createAuthToken(user.id, 'email_verify', 60 * 24);
      const verifyUrl = `${getAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(verifyToken)}`;
      await sendEmail({
        to: user.email,
        subject: 'Verify your mitro email address',
        text: `Welcome to mitro, ${user.name}.\n\nPlease verify your email address within 24 hours by opening this link:\n${verifyUrl}\n\nIf you did not create this account, you can safely ignore this message.`,
        category: 'verify',
      });

      const sessionToken = await createServerSession(user.id, req);
      setSessionCookie(res, sessionToken);

      res.status(201).json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
          emailVerified: user.emailVerified,
          authProvider: user.authProvider,
        },
        message: 'Account created. Check your email to verify your address before checkout.',
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', loginLimiter, async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(loginSchema, req.body);
      const [user] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);

      if (!user || user.isDeleted || !user.passwordHash) {
        throw new AppError(401, 'INVALID_CREDENTIALS', "That email or password doesn't match. Try again or reset your password.");
      }

      const valid = await bcrypt.compare(data.password, user.passwordHash);
      if (!valid) {
        throw new AppError(401, 'INVALID_CREDENTIALS', "That email or password doesn't match. Try again or reset your password.");
      }

      const sessionToken = await createServerSession(user.id, req);
      setSessionCookie(res, sessionToken);

      const cart = await getCartSummary(user.id);
      const wishes = await db.select({ productId: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.userId, user.id));

      res.json({
        user: {
          id: user.id,
          uid: user.uid,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
          emailVerified: user.emailVerified,
          authProvider: user.authProvider,
        },
        cartCount: cart.itemCount,
        wishlistIds: wishes.map((w) => w.productId),
      });
    } catch (err) {
      next(err);
    }
  });

  // Sync Firebase Google Sign-In into a server HttpOnly session cookie too
  app.post('/api/auth/google', async (req: AuthRequest, res: Response, next) => {
    try {
      const user = await resolveUserFromRequest(req);
      if (!user) {
        throw new AppError(401, 'GOOGLE_AUTH_FAILED', 'We could not verify your Google sign-in. Please try again.');
      }
      const sessionToken = await createServerSession(user.id, req);
      setSessionCookie(res, sessionToken);
      const cart = await getCartSummary(user.id);
      const wishes = await db.select({ productId: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.userId, user.id));
      res.json({
        user,
        cartCount: cart.itemCount,
        wishlistIds: wishes.map((w) => w.productId),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response, next) => {
    try {
      const rawCookie = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof rawCookie === 'string' && rawCookie.length > 10) {
        await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawCookie)));
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/verify-email', async (req: Request, res: Response, next) => {
    try {
      const token = String(req.body?.token ?? '').trim();
      if (!token || token.length < 20) {
        throw new AppError(400, 'INVALID_TOKEN', 'This verification link is incomplete or invalid.');
      }
      const tokenHash = hashToken(token);
      const [record] = await db
        .select()
        .from(authTokens)
        .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.type, 'email_verify'), isNull(authTokens.usedAt)))
        .limit(1);

      if (!record || record.expiresAt.getTime() < Date.now()) {
        throw new AppError(400, 'EXPIRED_TOKEN', 'This verification link has expired or was already used. Request a new one from your account banner.');
      }

      await db.transaction(async (tx) => {
        await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, record.id));
        await tx
          .update(users)
          .set({ emailVerified: true, emailVerifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, record.userId));
      });

      res.json({ ok: true, message: 'Your email address is now verified. You are ready to check out.' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/resend-verification', requireAuth, resetLimiter, async (req: AuthRequest, res: Response, next) => {
    try {
      const user = req.authUser!;
      if (user.emailVerified) {
        res.json({ ok: true, message: 'Your email is already verified.' });
        return;
      }
      const verifyToken = await createAuthToken(user.id, 'email_verify', 60 * 24);
      const verifyUrl = `${getAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(verifyToken)}`;
      await sendEmail({
        to: user.email,
        subject: 'Your new mitro verification link',
        text: `Hi ${user.name},\n\nClick the link below within 24 hours to verify your email address:\n${verifyUrl}`,
        category: 'verify',
      });
      res.json({ ok: true, message: 'A new verification link has been sent to your email.' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/forgot-password', resetLimiter, async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(forgotPasswordSchema, req.body);
      if (data.honeypot) {
        res.json({ ok: true, message: 'If an account matches that email, we have sent a reset link valid for 30 minutes.' });
        return;
      }
      const [user] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
      if (user && !user.isDeleted) {
        const token = await createAuthToken(user.id, 'password_reset', 30);
        const resetUrl = `${getAppBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
        await sendEmail({
          to: user.email,
          subject: 'Reset your mitro password',
          text: `Hi ${user.name},\n\nWe received a request to reset your password. This single-use link expires in 30 minutes:\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
          category: 'reset',
        });
      }
      // Generic response never reveals whether email exists
      res.json({
        ok: true,
        message: 'If an account matches that email, we have sent a single-use password reset link valid for 30 minutes.',
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(resetPasswordSchema, req.body);
      const tokenHash = hashToken(data.token);
      const [record] = await db
        .select()
        .from(authTokens)
        .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.type, 'password_reset'), isNull(authTokens.usedAt)))
        .limit(1);

      if (!record || record.expiresAt.getTime() < Date.now()) {
        throw new AppError(400, 'EXPIRED_TOKEN', 'This reset link is invalid or expired. Please request a fresh password reset link.');
      }

      const passwordHash = await bcrypt.hash(data.password, 12);
      await db.transaction(async (tx) => {
        await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, record.id));
        await tx.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, record.userId));
        // Invalidate all existing sessions after password change
        await tx.delete(sessions).where(eq(sessions.userId, record.userId));
      });

      clearSessionCookie(res);
      res.json({ ok: true, message: 'Your password has been updated. Please sign in with your new password.' });
    } catch (err) {
      next(err);
    }
  });

  // --- ACCOUNT ---
  app.patch('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(profileUpdateSchema, req.body);
      const [updated] = await db
        .update(users)
        .set({ name: data.name, phone: data.phone || null, updatedAt: new Date() })
        .where(eq(users.id, req.authUser!.id))
        .returning();
      res.json({
        user: {
          id: updated.id,
          uid: updated.uid,
          email: updated.email,
          name: updated.name,
          phone: updated.phone,
          role: updated.role,
          emailVerified: updated.emailVerified,
          authProvider: updated.authProvider,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/account', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(deleteAccountSchema, req.body);
      const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
      if (!user) throw new AppError(404, 'NOT_FOUND', 'Account not found.');

      // Block deletion if an order is actively processing/confirmed/shipped
      const activeOrders = await db
        .select({ orderNumber: orders.orderNumber, status: orders.status })
        .from(orders)
        .where(and(eq(orders.userId, user.id), inArray(orders.status, ['processing', 'confirmed', 'shipped'])))
        .limit(1);

      if (activeOrders.length > 0) {
        throw new AppError(
          409,
          'ACTIVE_ORDERS_BLOCK_DELETE',
          `You cannot delete your account while order ${activeOrders[0].orderNumber} is still ${activeOrders[0].status}. Please wait until it is delivered or contact support.`,
        );
      }

      if (user.passwordHash) {
        if (!data.password) {
          throw new AppError(400, 'PASSWORD_REQUIRED', 'Enter your current password to confirm account deletion.');
        }
        const ok = await bcrypt.compare(data.password, user.passwordHash);
        if (!ok) {
          throw new AppError(401, 'INVALID_PASSWORD', 'That password is incorrect. Account was not deleted.');
        }
      }

      const originalEmail = user.email;
      await db.transaction(async (tx) => {
        // Anonymize historical order records (keep accounting totals intact)
        await tx
          .update(orders)
          .set({
            userId: null,
            customerEmail: null,
            shippingAddress: {
              fullName: 'Deleted Customer',
              phone: '0000000000',
              line1: 'Anonymized',
              city: 'Anonymized',
              state: 'India',
              pincode: '000000',
            },
          })
          .where(eq(orders.userId, user.id));

        await tx.delete(addresses).where(eq(addresses.userId, user.id));
        await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
        await tx.delete(wishlistItems).where(eq(wishlistItems.userId, user.id));
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        await tx.delete(authTokens).where(eq(authTokens.userId, user.id));
        await tx
          .update(users)
          .set({
            email: `deleted+${user.id}@anonymized.invalid`,
            uid: `deleted:${user.id}:${crypto.randomBytes(6).toString('hex')}`,
            name: 'Deleted User',
            phone: null,
            passwordHash: null,
            isDeleted: true,
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id));
      });

      await sendEmail({
        to: originalEmail,
        subject: 'Your mitro account has been deleted',
        text: 'Your mitro profile, saved addresses, wishlist, and active sessions have been deleted. Completed order records remain anonymized for tax compliance.',
        category: 'account_deleted',
      });

      clearSessionCookie(res);
      res.json({ ok: true, message: 'Your account has been permanently deleted.' });
    } catch (err) {
      next(err);
    }
  });

  // --- CATALOG ---
  app.get('/api/categories', async (_req, res, next) => {
    try {
      const items = await listCategories();
      res.json({ categories: items });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products/search', async (req, res, next) => {
    try {
      const q = String(req.query['q'] ?? '');
      const suggestions = await searchSuggestions(q);
      res.json({ suggestions });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products', async (req, res, next) => {
    try {
      const toNum = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? n : undefined;
      };
      const result = await listProducts({
        category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
        subcategory: typeof req.query['subcategory'] === 'string' ? req.query['subcategory'] : undefined,
        q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
        size: typeof req.query['size'] === 'string' ? req.query['size'] : undefined,
        color: typeof req.query['color'] === 'string' ? req.query['color'] : undefined,
        brand: typeof req.query['brand'] === 'string' ? req.query['brand'] : undefined,
        minPrice: req.query['minPrice'] ? toNum(req.query['minPrice']) : undefined,
        maxPrice: req.query['maxPrice'] ? toNum(req.query['maxPrice']) : undefined,
        inStock: req.query['inStock'] === 'true',
        isNewArrival: req.query['newArrival'] === 'true',
        isBestSeller: req.query['bestSeller'] === 'true',
        isSale: req.query['sale'] === 'true',
        sort: typeof req.query['sort'] === 'string' ? req.query['sort'] : 'popularity',
        page: req.query['page'] ? toNum(req.query['page']) : 1,
        limit: req.query['limit'] ? toNum(req.query['limit']) : 12,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/products/:slug', async (req, res, next) => {
    try {
      const slug = String(req.params['slug']);
      const [product] = await db
        .select()
        .from(products)
        .where(and(eq(products.slug, slug), eq(products.isActive, true)))
        .limit(1);

      if (!product) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', "We couldn't find that piece. It may have sold out or moved.");
      }

      const productReviews = await db
        .select({
          id: reviews.id,
          productId: reviews.productId,
          authorName: reviews.authorName,
          rating: reviews.rating,
          title: reviews.title,
          body: reviews.body,
          verifiedPurchase: reviews.verifiedPurchase,
          createdAt: reviews.createdAt,
        })
        .from(reviews)
        .where(and(eq(reviews.productId, product.id), eq(reviews.approved, true)))
        .orderBy(desc(reviews.createdAt));

      const related = await db
        .select()
        .from(products)
        .where(and(eq(products.categorySlug, product.categorySlug), eq(products.isActive, true)))
        .orderBy(desc(products.popularity))
        .limit(5);

      res.json({
        product,
        reviews: productReviews,
        related: related.filter((r) => r.id !== product.id).slice(0, 4),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/products/:slug/reviews', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(reviewSchema, req.body);
      const slug = String(req.params['slug']);
      const [product] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');

      const boughtRows = await db
        .select({ orderId: orders.id })
        .from(orders)
        .innerJoin(orderItems, eq(orders.id, orderItems.orderId))
        .where(and(eq(orders.userId, req.authUser!.id), eq(orderItems.productId, product.id)))
        .limit(1);

      const [created] = await db
        .insert(reviews)
        .values({
          productId: product.id,
          userId: req.authUser!.id,
          authorName: req.authUser!.name,
          rating: data.rating,
          title: data.title,
          body: data.body,
          verifiedPurchase: boughtRows.length > 0,
          approved: true,
        })
        .returning();

      const stats = await db
        .select({
          avg: sql<number>`AVG(${reviews.rating})::real`,
          cnt: sql<number>`COUNT(*)::int`,
        })
        .from(reviews)
        .where(and(eq(reviews.productId, product.id), eq(reviews.approved, true)));

      await db
        .update(products)
        .set({
          ratingAvg: Number(stats[0]?.avg ?? data.rating),
          reviewCount: Number(stats[0]?.cnt ?? 1),
        })
        .where(eq(products.id, product.id));

      res.status(201).json({ review: created });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/pincode/:pin', (req, res, next) => {
    try {
      const pin = parseOrThrow(pincodeSchema, String(req.params['pin'] ?? ''));
      const prefix = Number(pin[0]);
      const metro = ['1', '2', '4', '5', '6', '7'].includes(pin[0]);
      const standardDays = metro ? '3–4 business days' : '5–7 business days';
      const expressDays = metro ? '1–2 business days' : '3–4 business days';
      const codAvailable = prefix <= 8;
      res.json({
        pincode: pin,
        serviceable: true,
        standardEstimate: standardDays,
        expressEstimate: expressDays,
        codAvailable,
        message: `Delivery available to ${pin}. Standard: ${standardDays}. ${codAvailable ? 'Cash on Delivery available.' : 'Prepaid orders only for this PIN code.'}`,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- CART ---
  app.get('/api/cart', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      res.json(await getCartSummary(req.authUser!.id));
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/cart', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(cartAddSchema, req.body);
      const [product] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, data.productId), eq(products.isActive, true)))
        .limit(1);
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'This product is no longer available.');

      const stock = getVariantStock(product, data.color, data.size);
      if (stock <= 0) {
        throw new AppError(409, 'OUT_OF_STOCK', `${product.name} in ${data.color} / ${data.size} is currently sold out.`);
      }

      const [existing] = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.userId, req.authUser!.id),
            eq(cartItems.productId, data.productId),
            eq(cartItems.size, data.size),
            eq(cartItems.color, data.color),
          ),
        )
        .limit(1);

      const nextQty = (existing?.quantity ?? 0) + data.quantity;
      const cappedQty = Math.min(nextQty, stock, 10);

      if (existing) {
        await db.update(cartItems).set({ quantity: cappedQty, updatedAt: new Date() }).where(eq(cartItems.id, existing.id));
      } else {
        await db.insert(cartItems).values({
          userId: req.authUser!.id,
          productId: data.productId,
          size: data.size,
          color: data.color,
          quantity: cappedQty,
        });
      }

      const summary = await getCartSummary(req.authUser!.id);
      const adjusted = nextQty > cappedQty;
      res.status(201).json({
        ...summary,
        ...(adjusted ? { notice: `Only ${stock} left in size ${data.size}. We've updated your cart.` } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/cart/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'INVALID_ID', 'Invalid cart item.');
      const data = parseOrThrow(cartUpdateSchema, req.body);

      const [item] = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.id, id), eq(cartItems.userId, req.authUser!.id)))
        .limit(1);
      if (!item) throw new AppError(404, 'NOT_FOUND', 'That item is no longer in your bag.');

      const [product] = await db.select().from(products).where(eq(products.id, item.productId)).limit(1);
      if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'That product is no longer available.');

      const stock = getVariantStock(product, item.color, item.size);
      if (stock <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, id));
        throw new AppError(409, 'OUT_OF_STOCK', `${product.name} just sold out in size ${item.size}. We removed it from your bag.`);
      }

      const finalQty = Math.min(data.quantity, stock);
      await db.update(cartItems).set({ quantity: finalQty, updatedAt: new Date() }).where(eq(cartItems.id, id));
      const summary = await getCartSummary(req.authUser!.id);
      res.json({
        ...summary,
        ...(data.quantity > finalQty ? { notice: `Only ${stock} left in size ${item.size}. We've updated your cart.` } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/cart/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const id = Number(req.params['id']);
      await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, req.authUser!.id)));
      res.json(await getCartSummary(req.authUser!.id));
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/coupons/validate', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(couponValidateSchema, req.body);
      const summary = await getCartSummary(req.authUser!.id);
      const result = await calculateCouponDiscount(data.code, summary.subtotalInr);
      res.json({
        code: result.couponCode,
        discountInr: result.discountInr,
        message: `Coupon ${result.couponCode} applied — you save ₹${result.discountInr.toLocaleString('en-IN')}.`,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- WISHLIST ---
  app.get('/api/wishlist', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const rows = await db
        .select({ product: products })
        .from(wishlistItems)
        .innerJoin(products, eq(wishlistItems.productId, products.id))
        .where(eq(wishlistItems.userId, req.authUser!.id))
        .orderBy(desc(wishlistItems.createdAt));
      res.json({ items: rows.map((r) => r.product) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/wishlist', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const productId = Number(req.body?.productId);
      if (!Number.isInteger(productId) || productId <= 0) {
        throw new AppError(400, 'INVALID_PRODUCT', 'Invalid product.');
      }
      const [existing] = await db
        .select()
        .from(wishlistItems)
        .where(and(eq(wishlistItems.userId, req.authUser!.id), eq(wishlistItems.productId, productId)))
        .limit(1);

      let saved = true;
      if (existing) {
        await db.delete(wishlistItems).where(eq(wishlistItems.id, existing.id));
        saved = false;
      } else {
        await db.insert(wishlistItems).values({ userId: req.authUser!.id, productId });
      }
      const all = await db
        .select({ productId: wishlistItems.productId })
        .from(wishlistItems)
        .where(eq(wishlistItems.userId, req.authUser!.id));
      res.json({ saved, wishlistIds: all.map((w) => w.productId) });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/wishlist/:productId', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const productId = Number(req.params['productId']);
      await db
        .delete(wishlistItems)
        .where(and(eq(wishlistItems.userId, req.authUser!.id), eq(wishlistItems.productId, productId)));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // --- ADDRESSES ---
  app.get('/api/addresses', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const rows = await db
        .select()
        .from(addresses)
        .where(eq(addresses.userId, req.authUser!.id))
        .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
      res.json({ addresses: rows });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/addresses', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(addressSchema, req.body);
      if (data.isDefault) {
        await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.authUser!.id));
      }
      const [created] = await db
        .insert(addresses)
        .values({
          userId: req.authUser!.id,
          fullName: data.fullName,
          phone: data.phone,
          line1: data.line1,
          line2: data.line2 || null,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          label: data.label,
          isDefault: Boolean(data.isDefault),
        })
        .returning();
      res.status(201).json({ address: created });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const id = Number(req.params['id']);
      await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)));
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // --- ORDERS & CHECKOUT ---
  app.post('/api/orders', requireAuth, requireVerifiedEmail, checkoutLimiter, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(checkoutSchema, req.body);
      const userId = req.authUser!.id;

      // Resolve address (ownership enforced)
      let shippingAddress;
      if (data.addressId) {
        const [addr] = await db
          .select()
          .from(addresses)
          .where(and(eq(addresses.id, data.addressId), eq(addresses.userId, userId)))
          .limit(1);
        if (!addr) throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Selected delivery address was not found.');
        shippingAddress = {
          fullName: addr.fullName,
          phone: addr.phone,
          line1: addr.line1,
          line2: addr.line2 || undefined,
          city: addr.city,
          state: addr.state,
          pincode: addr.pincode,
        };
      } else {
        shippingAddress = {
          fullName: data.address!.fullName,
          phone: data.address!.phone,
          line1: data.address!.line1,
          line2: data.address!.line2 || undefined,
          city: data.address!.city,
          state: data.address!.state,
          pincode: data.address!.pincode,
        };
      }

      if (data.simulatePaymentFailure && data.paymentMethod !== 'cod') {
        throw new AppError(402, 'PAYMENT_FAILED', "Your payment didn't go through. You haven't been charged.");
      }

      const createdOrder = await db.transaction(async (tx) => {
        const cartRows = await tx
          .select({ cartItem: cartItems, product: products })
          .from(cartItems)
          .innerJoin(products, eq(cartItems.productId, products.id))
          .where(eq(cartItems.userId, userId));

        if (cartRows.length === 0) {
          throw new AppError(400, 'EMPTY_CART', 'Your bag is empty. Add items before checking out.');
        }

        let subtotalInr = 0;
        const preparedItems: {
          productId: number;
          productName: string;
          productSlug: string;
          size: string;
          color: string;
          unitPriceInr: number;
          quantity: number;
          lineTotalInr: number;
          silhouette: string;
          colorHex: string;
        }[] = [];

        for (const { cartItem, product } of cartRows) {
          const stock = getVariantStock(product, cartItem.color, cartItem.size);
          if (stock < cartItem.quantity) {
            throw new AppError(
              409,
              'INSUFFICIENT_STOCK',
              stock > 0
                ? `Only ${stock} left of ${product.name} in size ${cartItem.size}. Update your bag to continue.`
                : `${product.name} in size ${cartItem.size} just sold out. Remove it from your bag to continue.`,
            );
          }

          const unitPrice = product.priceInr;
          const lineTotal = unitPrice * cartItem.quantity;
          subtotalInr += lineTotal;
          const colorHex = product.colors.find((c) => c.name === cartItem.color)?.hex ?? '#3E4A3D';

          preparedItems.push({
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            size: cartItem.size,
            color: cartItem.color,
            unitPriceInr: unitPrice,
            quantity: cartItem.quantity,
            lineTotalInr: lineTotal,
            silhouette: product.silhouette,
            colorHex,
          });

          // Decrement variant stock safely
          const updatedVariantMap = { ...(product.stockByVariant ?? {}) };
          const key = `${cartItem.color}::${cartItem.size}`;
          updatedVariantMap[key] = Math.max(0, stock - cartItem.quantity);
          const nextTotal = Math.max(0, product.totalStock - cartItem.quantity);
          await tx
            .update(products)
            .set({ stockByVariant: updatedVariantMap, totalStock: nextTotal, updatedAt: new Date() })
            .where(eq(products.id, product.id));
        }

        const { discountInr, couponCode } = await calculateCouponDiscount(data.couponCode || undefined, subtotalInr);
        const taxableBase = Math.max(0, subtotalInr - discountInr);
        const shippingInr = data.deliveryOption === 'express' ? 249 : taxableBase >= 2500 ? 0 : 149;
        // GST included estimate shown transparently (5% apparel <= 1000, 12% standard display)
        const taxInr = Math.round((taxableBase * 5) / 105);
        const totalInr = taxableBase + shippingInr;

        const orderNumber = `MTR-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
        const paymentReference =
          data.paymentMethod === 'cod'
            ? null
            : `test_${data.paymentMethod === 'razorpay_test' ? 'rzp' : 'str'}_${crypto.randomBytes(6).toString('hex')}`;

        const [order] = await tx
          .insert(orders)
          .values({
            orderNumber,
            userId,
            status: 'processing',
            paymentMethod: data.paymentMethod,
            paymentStatus: data.paymentMethod === 'cod' ? 'pending' : 'paid',
            paymentReference,
            deliveryOption: data.deliveryOption,
            subtotalInr,
            discountInr,
            shippingInr,
            taxInr,
            totalInr,
            couponCode,
            shippingAddress,
            customerEmail: req.authUser!.email,
            trackingCode: `TRK${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            notes: data.notes || null,
          })
          .returning();

        for (const line of preparedItems) {
          await tx.insert(orderItems).values({
            orderId: order.id,
            ...line,
          });
        }

        await tx.delete(cartItems).where(eq(cartItems.userId, userId));

        return { ...order, items: preparedItems };
      });

      await sendEmail({
        to: req.authUser!.email,
        subject: `Order ${createdOrder.orderNumber} confirmed — mitro`,
        text: `Thank you for your order, ${shippingAddress.fullName}.\n\nOrder: ${createdOrder.orderNumber}\nTotal: ₹${createdOrder.totalInr.toLocaleString('en-IN')}\nPayment: ${createdOrder.paymentMethod.toUpperCase()}\n\nWe will notify you when your shipment leaves our studio.`,
        category: 'order',
      });

      res.status(201).json({ order: createdOrder });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const userOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.userId, req.authUser!.id))
        .orderBy(desc(orders.createdAt));

      const ids = userOrders.map((o) => o.id);
      const itemsRows =
        ids.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];

      const byOrder = new Map<number, typeof itemsRows>();
      for (const item of itemsRows) {
        const list = byOrder.get(item.orderId) ?? [];
        list.push(item);
        byOrder.set(item.orderId, list);
      }

      res.json({
        orders: userOrders.map((o) => ({
          ...o,
          items: byOrder.get(o.id) ?? [],
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/:orderNumber', requireAuth, async (req: AuthRequest, res: Response, next) => {
    try {
      const orderNumber = String(req.params['orderNumber']);
      const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
      if (!order) {
        throw new AppError(404, 'ORDER_NOT_FOUND', "We couldn't find that order number.");
      }
      if (order.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this order.');
      }
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      res.json({ order: { ...order, items } });
    } catch (err) {
      next(err);
    }
  });

  // --- FEEDBACK / CONTACT / NEWSLETTER ---
  app.post('/api/feedback', optionalAuth, feedbackLimiter, async (req: AuthRequest, res: Response, next) => {
    try {
      const data = parseOrThrow(feedbackSchema, req.body);
      if (data.honeypot) {
        res.status(201).json({ ok: true, message: 'Thanks, we read every message.' });
        return;
      }
      await db.insert(feedback).values({
        userId: req.authUser?.id ?? null,
        orderNumber: data.orderNumber || null,
        rating: data.rating,
        category: data.category,
        message: data.message,
        email: data.email || req.authUser?.email || null,
        screenshotName: data.screenshotName || null,
        screenshotDataUrl: data.screenshotDataUrl || null,
        status: 'open',
      });
      res.status(201).json({ ok: true, message: 'Thanks, we read every message.' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/contact', feedbackLimiter, async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(contactSchema, req.body);
      if (data.honeypot) {
        res.status(201).json({ ok: true, message: 'Message received. Our team responds within 1 business day.' });
        return;
      }
      await db.insert(contactMessages).values({
        name: data.name,
        email: data.email,
        subject: data.subject,
        message: data.message,
      });
      res.status(201).json({ ok: true, message: 'Message received. Our team responds within 1 business day.' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/newsletter', feedbackLimiter, async (req: Request, res: Response, next) => {
    try {
      const data = parseOrThrow(newsletterSchema, req.body);
      if (data.honeypot) {
        res.json({ ok: true, message: 'You are subscribed to mitro updates.' });
        return;
      }
      await db
        .insert(newsletterSubscribers)
        .values({ email: data.email })
        .onConflictDoNothing({ target: newsletterSubscribers.email });
      res.json({ ok: true, message: 'Thank you for subscribing to our seasonal dispatches.' });
    } catch (err) {
      next(err);
    }
  });

  // --- ADMIN ---
  app.get('/api/admin/stats', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const [orderStats] = await db
        .select({
          totalRevenue: sql<number>`COALESCE(SUM(${orders.totalInr}), 0)::int`,
          orderCount: sql<number>`COUNT(*)::int`,
          processingCount: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} = 'processing')::int`,
        })
        .from(orders);

      const [productStats] = await db
        .select({
          totalProducts: sql<number>`COUNT(*)::int`,
          lowStockCount: sql<number>`COUNT(*) FILTER (WHERE ${products.totalStock} <= 10)::int`,
        })
        .from(products);

      const [userStats] = await db
        .select({ totalUsers: sql<number>`COUNT(*) FILTER (WHERE ${users.isDeleted} = false)::int` })
        .from(users);

      const [feedbackStats] = await db
        .select({ openFeedback: sql<number>`COUNT(*) FILTER (WHERE ${feedback.status} = 'open')::int` })
        .from(feedback);

      res.json({
        stats: {
          totalRevenueInr: orderStats?.totalRevenue ?? 0,
          orderCount: orderStats?.orderCount ?? 0,
          processingCount: orderStats?.processingCount ?? 0,
          totalProducts: productStats?.totalProducts ?? 0,
          lowStockCount: productStats?.lowStockCount ?? 0,
          totalUsers: userStats?.totalUsers ?? 0,
          openFeedback: feedbackStats?.openFeedback ?? 0,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/products', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const rows = await db.select().from(products).orderBy(desc(products.updatedAt));
      res.json({ products: rows });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/products', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const data = parseOrThrow(adminProductSchema, req.body);
      const perVariant = Math.max(0, Math.floor(data.totalStock / Math.max(1, data.colors.length * data.sizes.length)));
      const stockMap: Record<string, number> = {};
      for (const c of data.colors) {
        for (const s of data.sizes) {
          stockMap[`${c.name}::${s}`] = perVariant;
        }
      }
      const [created] = await db
        .insert(products)
        .values({
          ...data,
          compareAtInr: data.compareAtInr ?? null,
          stockByVariant: stockMap,
          popularity: 50,
        })
        .returning();
      res.status(201).json({ product: created });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/products/:id', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'INVALID_ID', 'Invalid product ID.');
      const totalStock = req.body?.totalStock !== undefined ? Number(req.body.totalStock) : undefined;
      const priceInr = req.body?.priceInr !== undefined ? Number(req.body.priceInr) : undefined;
      const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;

      if (totalStock !== undefined && (!Number.isInteger(totalStock) || totalStock < 0)) {
        throw new AppError(400, 'INVALID_STOCK', 'Stock must be a non-negative integer.');
      }
      if (priceInr !== undefined && (!Number.isInteger(priceInr) || priceInr < 99)) {
        throw new AppError(400, 'INVALID_PRICE', 'Price must be at least ₹99.');
      }

      const [updated] = await db
        .update(products)
        .set({
          ...(totalStock !== undefined ? { totalStock } : {}),
          ...(priceInr !== undefined ? { priceInr } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(products.id, id))
        .returning();
      if (!updated) throw new AppError(404, 'NOT_FOUND', 'Product not found.');
      res.json({ product: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/orders', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
      res.json({ orders: rows });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/orders/:id/status', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const id = Number(req.params['id']);
      const data = parseOrThrow(adminOrderStatusSchema, req.body);
      const [updated] = await db
        .update(orders)
        .set({
          status: data.status,
          ...(data.trackingCode ? { trackingCode: data.trackingCode } : {}),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!updated) throw new AppError(404, 'NOT_FOUND', 'Order not found.');

      if (data.status === 'delivered' && updated.customerEmail) {
        await sendEmail({
          to: updated.customerEmail,
          subject: `Order ${updated.orderNumber} delivered — How was your experience?`,
          text: `Your mitro order ${updated.orderNumber} has been delivered.\n\nWe'd love to hear how everything fits. Reply or leave feedback anytime from your account.`,
          category: 'delivery',
        });
      }
      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerified: users.emailVerified,
          authProvider: users.authProvider,
          isDeleted: users.isDeleted,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(100);
      res.json({ users: rows });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/feedback', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const rows = statusFilter
        ? await db.select().from(feedback).where(eq(feedback.status, statusFilter)).orderBy(desc(feedback.createdAt))
        : await db.select().from(feedback).orderBy(desc(feedback.createdAt));
      res.json({ feedback: rows });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/admin/feedback/:id', requireAuth, requireAdmin, adminLimiter, async (req, res, next) => {
    try {
      const id = Number(req.params['id']);
      const status = req.body?.status === 'open' ? 'open' : 'resolved';
      const [updated] = await db.update(feedback).set({ status }).where(eq(feedback.id, id)).returning();
      if (!updated) throw new AppError(404, 'NOT_FOUND', 'Feedback entry not found.');
      res.json({ entry: updated });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/outbox', requireAuth, requireAdmin, adminLimiter, async (_req, res, next) => {
    try {
      const rows = await db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(40);
      res.json({ messages: rows });
    } catch (err) {
      next(err);
    }
  });

  // Unknown API route 404
  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'That endpoint does not exist.'));
  });

  // Vite dev middleware or production static assets
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.use(errorHandler);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`mitro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start mitro server:', err);
  process.exit(1);
});
