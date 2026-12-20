import { z } from 'zod';

const safeTrim = (max: number) => z.string().trim().min(1, 'This field is required.').max(max);

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password is too long.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter.')
  .regex(/[a-z]/, 'Include at least one lowercase letter.')
  .regex(/[0-9]/, 'Include at least one number.');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.');

export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit Indian PIN code.');

export const registerSchema = z
  .object({
    name: safeTrim(80).regex(/^[a-zA-Z\s.'-]+$/, 'Name can only contain letters and basic punctuation.'),
    email: emailSchema,
    password: passwordSchema,
    phone: indianPhoneSchema.optional().or(z.literal('')),
    acceptTerms: z.literal(true, {
      error: 'Please accept the Terms and Privacy Policy to continue.',
    }),
    honeypot: z.string().max(0).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password.').max(128),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
    honeypot: z.string().max(0).optional(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, 'Invalid or missing reset link.').max(200),
    password: passwordSchema,
  })
  .strict();

export const profileUpdateSchema = z
  .object({
    name: safeTrim(80),
    phone: indianPhoneSchema.optional().or(z.literal('')),
  })
  .strict();

export const addressSchema = z
  .object({
    fullName: safeTrim(80),
    phone: indianPhoneSchema,
    line1: safeTrim(160),
    line2: z.string().trim().max(160).optional().or(z.literal('')),
    city: safeTrim(60),
    state: safeTrim(60),
    pincode: pincodeSchema,
    label: z.enum(['Home', 'Work', 'Other']).default('Home'),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const cartAddSchema = z
  .object({
    productId: z.number().int().positive(),
    size: safeTrim(24),
    color: safeTrim(40),
    quantity: z.number().int().min(1).max(10),
  })
  .strict();

export const cartUpdateSchema = z
  .object({
    quantity: z.number().int().min(1).max(10),
  })
  .strict();

export const couponValidateSchema = z
  .object({
    code: z.string().trim().toUpperCase().min(2).max(32),
  })
  .strict();

export const checkoutSchema = z
  .object({
    addressId: z.number().int().positive().optional(),
    address: addressSchema.optional(),
    deliveryOption: z.enum(['standard', 'express']),
    paymentMethod: z.enum(['cod', 'razorpay_test', 'stripe_test']),
    couponCode: z.string().trim().toUpperCase().max(32).optional().or(z.literal('')),
    notes: z.string().trim().max(300).optional().or(z.literal('')),
    simulatePaymentFailure: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Boolean(data.addressId || data.address), {
    message: 'Select a saved address or enter a delivery address.',
    path: ['address'],
  });

export const reviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    title: safeTrim(100),
    body: z.string().trim().min(10, 'Write at least 10 characters.').max(1200),
  })
  .strict();

export const feedbackSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    category: z.enum(['Bug', 'Suggestion', 'Product', 'Delivery', 'Other']),
    message: z.string().trim().min(8, 'Share at least a short sentence.').max(1500),
    email: emailSchema.optional().or(z.literal('')),
    orderNumber: z.string().trim().max(40).optional().or(z.literal('')),
    screenshotName: z.string().trim().max(120).optional().or(z.literal('')),
    screenshotDataUrl: z
      .string()
      .max(280000, 'Screenshot must be smaller than 200 KB.')
      .refine(
        (val) => !val || /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
        'Only PNG, JPG, or WebP screenshots are accepted.',
      )
      .optional()
      .or(z.literal('')),
    honeypot: z.string().max(0).optional(),
  })
  .strict();

export const contactSchema = z
  .object({
    name: safeTrim(80),
    email: emailSchema,
    subject: safeTrim(120),
    message: z.string().trim().min(10, 'Please include a few more details.').max(2000),
    honeypot: z.string().max(0).optional(),
  })
  .strict();

export const newsletterSchema = z
  .object({
    email: emailSchema,
    honeypot: z.string().max(0).optional(),
  })
  .strict();

export const deleteAccountSchema = z
  .object({
    confirmation: z.literal('DELETE', {
      error: 'Type DELETE in capital letters to confirm.',
    }),
    password: z.string().max(128).optional(),
  })
  .strict();

export const adminProductSchema = z
  .object({
    name: safeTrim(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens.')
      .min(2)
      .max(120),
    sku: safeTrim(40),
    brand: safeTrim(60).default('mitro'),
    categorySlug: z.enum(['men', 'women', 'kids', 'accessories']),
    subcategory: safeTrim(60),
    priceInr: z.number().int().min(99).max(500000),
    compareAtInr: z.number().int().min(99).max(500000).nullable().optional(),
    shortDescription: safeTrim(240),
    description: safeTrim(2000),
    fabricCare: safeTrim(800),
    fitNotes: safeTrim(300),
    silhouette: z.string().trim().min(2).max(40).default('shirt'),
    imageAlt: safeTrim(200),
    colors: z
      .array(
        z.object({
          name: safeTrim(30),
          hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        }),
      )
      .min(1)
      .max(8),
    sizes: z.array(safeTrim(20)).min(1).max(10),
    totalStock: z.number().int().min(0).max(10000),
    isNewArrival: z.boolean().default(false),
    isBestSeller: z.boolean().default(false),
    isSale: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .strict();

export const adminOrderStatusSchema = z
  .object({
    status: z.enum(['processing', 'confirmed', 'shipped', 'delivered', 'cancelled']),
    trackingCode: z.string().trim().max(60).optional(),
  })
  .strict();

export function getPasswordStrength(password: string): {
  score: number;
  label: string;
  checks: { label: string; ok: boolean }[];
} {
  const checks = [
    { label: '8+ characters', ok: password.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number', ok: /[0-9]/.test(password) },
  ];
  const score = checks.filter((c) => c.ok).length;
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  return { score, label, checks };
}
