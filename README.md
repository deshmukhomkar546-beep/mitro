# mitro — Full-Stack Clothing E-Commerce Platform

Contemporary Indian essentials across **Men**, **Women**, **Kids**, and **Accessories**, crafted with React, Vite, Express, TypeScript, Tailwind CSS v4, and PostgreSQL (Drizzle ORM on Cloud SQL).

## Stack Overview
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4 (`Cormorant Garamond` + `DM Sans`)
- **Backend**: Express REST API (`server.ts`) with Zod validation, CSRF origin checks, centralized error handling (`{ code, message, fieldErrors, requestId }`), and rate limiting (Upstash Redis with local in-memory fallback)
- **Database**: PostgreSQL with Drizzle ORM (`src/db/schema.ts`) and Row Level Security policies (`src/db/rls-policies.sql`)
- **Authentication**: Dual Firebase Google Sign-In + bcrypt email/password accounts with hashed single-use verification & password reset tokens and `HttpOnly; Secure; SameSite=None; Partitioned` session cookies

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your server-side database, email, and payment variables. Never prefix private secrets with `VITE_`.
3. Push schema & apply RLS policies:
   ```bash
   npm run db:push
   psql "$SQL_HOST/$SQL_DB_NAME" -f src/db/rls-policies.sql
   ```
4. Seed demo categories, 48 products, and promo coupons (`WELCOME10`, `MITRO500`, `LINEN15`):
   ```bash
   npm run db:seed
   ```
5. Run automated validation, CSRF, and rate-limit tests:
   ```bash
   npm test
   ```
6. Start development server on port 3000:
   ```bash
   npm run dev
   ```

## Testing Email Flows Locally
When `RESEND_API_KEY` is unset, `server/email.ts` safely logs transactional verification, password reset, order confirmation, delivery, and account deletion emails into the PostgreSQL `email_outbox` table. Administrators can inspect them directly under **Admin Dashboard → Email Outbox**.

## Security Checklist
- All private secrets (DB credentials, `RESEND_API_KEY`, `RAZORPAY_KEY_SECRET`, `STRIPE_SECRET_KEY`, `UPSTASH_REDIS_REST_TOKEN`) stay strictly server-side.
- Prices, coupon discounts, GST estimates, shipping fees, and variant stock decrements are recalculated atomically on the server inside PostgreSQL transactions.
- Passwords hashed with `bcryptjs` (cost 12); reset & verification tokens stored SHA-256 hashed and invalidated after single use.
- Ownership checks (`userId` scoping) enforced on every cart, wishlist, address, order, and account route to prevent IDOR.
- PostgreSQL RLS policies provided in `src/db/rls-policies.sql` for non-superuser runtime roles using `app.current_user_id` and `app.current_user_role`.
- Analytics (`src/lib/analytics.ts`) strictly gated behind explicit cookie consent and scrubbed of emails, passwords, phones, addresses, and tokens.

## Backup & Restore Policy
- **Schedule**: Automated daily encrypted PostgreSQL snapshots with point-in-time recovery (PITR).
- **Retention**: 7 daily, 4 weekly, and 3 monthly backups replicated to a secondary region.
- **Targets**: **RPO** ≤ 24 hours · **RTO** ≤ 4 hours.
- **Manual snapshot before migration**:
  ```bash
  pg_dump -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" -Fc -f "mitro_$(date +%F).dump"
  ```
- **Restore verification**:
  ```bash
  pg_restore -h "$STAGING_HOST" -U "$STAGING_ADMIN" -d "$STAGING_DB" --clean --if-exists mitro_YYYY-MM-DD.dump
  ```
- Keep product images versioned in object storage and alert Slack/email on any backup job failure.

## Pre-Launch Checklist
- [ ] Run `npm test`, `npm run lint`, and `npm run build`.
- [ ] Scan `dist/` to confirm zero server secret keys appear in the client bundle.
- [ ] Verify every `<img>` has meaningful `alt` text and decorative graphics use `aria-hidden="true"` or `alt=""`.
- [ ] Apply `src/db/rls-policies.sql` and test cross-user isolation (User A cannot access User B orders/addresses/wishlist).
- [ ] Configure `RESEND_API_KEY`, `UPSTASH_REDIS_REST_URL`, `RAZORPAY_KEY_*` / `STRIPE_*`, and `VITE_SENTRY_DSN` in production secrets.
- [ ] Test a real backup restore into staging.
