import { z } from 'zod';
import { DEFAULT_STAFF_PERMISSIONS, VALID_STAFF_PERMISSIONS } from '../config/permissions.js';

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Enter a valid email address').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
      .regex(/[a-z]/, 'Password must include at least one lowercase letter')
      .regex(/[0-9]/, 'Password must include at least one number'),
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms and Privacy Policy' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10, 'Reset token is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Password must include an uppercase letter')
      .regex(/[a-z]/, 'Password must include a lowercase letter')
      .regex(/[0-9]/, 'Password must include a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'New password must include an uppercase letter')
      .regex(/[a-z]/, 'New password must include a lowercase letter')
      .regex(/[0-9]/, 'New password must include a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  preferredLanguage: z.enum(['en', 'hi']).optional(),
  preferredCity: z.string().trim().max(100).optional(),
  preferredState: z.string().trim().max(100).optional(),
  profileVisibility: z.enum(['private', 'household']).optional(),
  consentAnalytics: z.boolean().optional(),
  consentEmailAlerts: z.boolean().optional(),
  notificationSettings: z
    .object({
      inAppAlerts: z.boolean().optional(),
      emailAlerts: z.boolean().optional(),
      alertCategories: z.array(z.string()).optional(),
      frequency: z.enum(['immediate', 'daily_digest', 'weekly_digest']).optional(),
      watchedCities: z.array(z.string()).optional(),
    })
    .optional(),
});

export const familyPreferenceSchema = z.object({
  householdSize: z.number().int().min(1).max(25),
  childrenPresent: z.boolean(),
  olderAdultsPresent: z.boolean(),
  sensitiveGroupPrecautions: z.boolean(),
  outdoorWorkerPreference: z.boolean(),
  generalRequirements: z.string().trim().max(500).optional().default(''),
  householdProfiles: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        ageGroup: z.enum(['child', 'adult', 'older_adult']),
        sensitivityFlag: z.boolean().default(false),
        outdoorRoutine: z.string().trim().max(120).optional().default(''),
      })
    )
    .optional(),
});

export const savedLocationSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(80),
  city: z.string().trim().min(1, 'City is required').max(100),
  state: z.string().trim().max(100).optional().default(''),
  country: z.string().trim().max(80).optional().default('India'),
  stationId: z.string().trim().max(120).optional().default(''),
  provider: z.enum(['cpcb', 'openaq', 'auto']).optional().default('auto'),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  isDefault: z.boolean().optional().default(false),
});

export const assistantChatSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1, 'Message is required').max(2000),
  city: z.string().trim().max(100).optional().default(''),
  stationId: z.string().trim().max(120).optional().default(''),
});

export const createOrderSchema = z.object({
  planSlug: z.string().trim().min(1, 'Plan is required'),
  couponCode: z.string().trim().max(40).optional().default(''),
});

export const verifyPaymentSchema = z.object({
  internalOrderId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export const refundRequestSchema = z.object({
  paymentId: z.string().min(1, 'Payment ID is required'),
  amountPaise: z.number().int('Refund amount must be an integer in paise').positive().optional(),
  reason: z.string().trim().min(5, 'Please provide a clear refund reason').max(1000),
});

export const feedbackSchema = z.object({
  type: z.enum(['feedback', 'contact', 'station_issue']).optional().default('feedback'),
  category: z.string().trim().min(2).max(80),
  subject: z.string().trim().max(160).optional().default(''),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(3000),
  pageReference: z.string().trim().max(200).optional().default(''),
  stationId: z.string().trim().max(120).optional().default(''),
  contactEmail: z.string().trim().email().optional().or(z.literal('')),
  contactName: z.string().trim().max(120).optional().default(''),
  attachmentName: z.string().trim().max(160).optional().default(''),
});

export const advisorySchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(4000),
  locationScope: z.string().trim().min(2).max(120),
  severity: z.enum(['info', 'moderate', 'high', 'critical']).default('info'),
  sourceReference: z.string().trim().min(2).max(200),
  expiryDate: z.string().nullable().optional(),
  reviewStatus: z.enum(['draft', 'pending_review', 'approved', 'rejected', 'archived']).optional(),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/),
  permissions: z
    .array(z.enum(VALID_STAFF_PERMISSIONS))
    .default([...DEFAULT_STAFF_PERMISSIONS]),
});
