import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { UserProfile } from '../models/UserProfile.js';
import { FamilyPreference } from '../models/FamilyPreference.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';
import { generateRandomToken, sha256Hex } from '../utils/crypto.js';
import { recordAuditLog } from '../utils/auditLogger.js';
import { getUserEntitlements } from '../services/subscription/entitlementService.js';

function signAuthToken(user, tokenId, expiresIn = env.jwtExpiresIn) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      jti: tokenId,
    },
    env.jwtSecret,
    { expiresIn }
  );
}

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissions || [],
    status: user.status,
    emailVerified: user.emailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const verificationToken = generateRandomToken(24);

  // Public registration can ONLY create regular 'user' accounts
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'user',
    permissions: [],
    status: 'active',
    emailVerified: false,
    emailVerificationTokenHash: sha256Hex(verificationToken),
    emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    acceptedTermsAt: new Date(),
  });

  await UserProfile.create({ userId: user._id });
  await FamilyPreference.create({ userId: user._id });

  const tokenId = generateRandomToken(12);
  const token = signAuthToken(user, tokenId);

  user.activeSessions.push({
    tokenId,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 120),
    ip: req.ip || '',
  });
  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'user_register',
    resource: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
  });

  const entitlements = await getUserEntitlements(user._id);

  res.status(201).json({
    success: true,
    data: {
      token,
      user: sanitizeUser(user),
      entitlements,
      verificationRequired: false,
      ...(env.nodeEnv !== 'production' ? { devVerificationToken: verificationToken } : {}),
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password, rememberMe } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    await recordAuditLog({
      action: 'login_failed',
      resource: 'User',
      result: 'failure',
      metadata: { email },
      ipAddress: req.ip,
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    await recordAuditLog({
      actor: user,
      action: 'login_failed',
      resource: 'User',
      resourceId: user._id,
      result: 'failure',
      ipAddress: req.ip,
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status === 'disabled') {
    throw new AppError('Your account has been deactivated', 403, 'ACCOUNT_DISABLED');
  }

  const tokenId = generateRandomToken(12);
  const expiresIn = rememberMe ? '30d' : env.jwtExpiresIn;
  const token = signAuthToken(user, tokenId, expiresIn);

  user.lastLoginAt = new Date();
  user.activeSessions = [
    ...user.activeSessions.slice(-4),
    {
      tokenId,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 120),
      ip: req.ip || '',
    },
  ];
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'user_login',
    resource: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
  });

  const entitlements = await getUserEntitlements(user._id);

  res.json({
    success: true,
    data: {
      token,
      user: sanitizeUser(user),
      entitlements,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.user && req.tokenId) {
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { activeSessions: { tokenId: req.tokenId } } }
    );
  }
  res.json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await UserProfile.findOne({ userId: req.user._id }).lean();
  const entitlements = await getUserEntitlements(req.user._id);
  res.json({
    success: true,
    data: {
      user: sanitizeUser(req.user),
      profile,
      entitlements,
    },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  // Never reveal whether email exists
  let devResetToken;
  if (user && user.status === 'active') {
    const rawToken = generateRandomToken(32);
    user.passwordResetTokenHash = sha256Hex(rawToken);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    if (env.nodeEnv !== 'production') {
      devResetToken = rawToken;
    }
    await recordAuditLog({
      actor: user,
      action: 'password_reset_requested',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip,
    });
  }

  res.json({
    success: true,
    message:
      'If an account matches that email address, password reset instructions have been generated.',
    ...(devResetToken ? { devResetToken } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = sha256Hex(token);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    throw new AppError('Reset token is invalid or has expired', 400, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.activeSessions = [];
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'password_reset_completed',
    resource: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Password has been reset successfully. Please sign in with your new password.',
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const token = String(req.body?.token || req.query?.token || '');
  if (!token) {
    throw new AppError('Verification token is required', 400, 'TOKEN_REQUIRED');
  }

  const user = await User.findOne({
    emailVerificationTokenHash: sha256Hex(token),
    emailVerificationExpiresAt: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

  if (!user) {
    throw new AppError('Verification link is invalid or expired', 400, 'INVALID_VERIFICATION_TOKEN');
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();

  res.json({
    success: true,
    message: 'Email address verified successfully.',
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  // Revoke all other sessions while preserving the caller's active session tokenId
  user.activeSessions = req.tokenId
    ? user.activeSessions.filter((s) => s.tokenId === req.tokenId)
    : [];
  await user.save();

  await recordAuditLog({
    actor: user,
    action: 'password_changed',
    resource: 'User',
    resourceId: user._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Password updated successfully.',
  });
});
