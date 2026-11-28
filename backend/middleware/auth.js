import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { AppError, asyncHandler } from '../utils/asyncHandler.js';

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = req.cookies?.bw_token || null;
  return bearerToken || cookieToken;
}

function isActiveTokenSession(user, decoded) {
  if (!decoded?.jti) return true;
  if (!Array.isArray(user.activeSessions)) return false;
  return user.activeSessions.some((s) => s.tokenId === decoded.jti);
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);

  if (!token) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('Account no longer exists', 401, 'UNAUTHORIZED');
  }

  if (user.status === 'disabled') {
    throw new AppError('This account has been deactivated', 403, 'ACCOUNT_DISABLED');
  }

  if (!isActiveTokenSession(user, decoded)) {
    throw new AppError('Session has been logged out or revoked. Please sign in again.', 401, 'SESSION_REVOKED');
  }

  req.user = user;
  req.tokenId = decoded.jti || '';
  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);
    if (user && user.status === 'active' && isActiveTokenSession(user, decoded)) {
      req.user = user;
      req.tokenId = decoded.jti || '';
    }
  } catch {
    // Ignore invalid optional tokens on public endpoints
  }
  next();
});

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to access this resource', 403, 'FORBIDDEN')
      );
    }
    next();
  };
}

export function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

export function requirePermission(permission) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (hasPermission(req.user, permission)) {
      return next();
    }
    return next(
      new AppError(`Missing required permission: ${permission}`, 403, 'FORBIDDEN')
    );
  };
}

export function requireAnyPermission(...permissions) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (permissions.some((perm) => hasPermission(req.user, perm))) {
      return next();
    }
    return next(
      new AppError(`Missing one of required permissions: ${permissions.join(', ')}`, 403, 'FORBIDDEN')
    );
  };
}

export const maintenanceGuard = asyncHandler(async (req, res, next) => {
  if (
    req.path.startsWith('/api/health') ||
    req.path.startsWith('/api/auth') ||
    req.path.startsWith('/api/admin') ||
    req.path.startsWith('/api/public/settings')
  ) {
    return next();
  }

  const setting = await SystemSetting.findOne({ key: 'global' }).lean();
  if (setting?.maintenanceMode) {
    if (req.user?.role === 'admin') {
      return next();
    }
    return res.status(503).json({
      success: false,
      error: {
        code: 'MAINTENANCE_MODE',
        message: setting.maintenanceMessage || 'System is under scheduled maintenance.',
      },
    });
  }
  next();
});
