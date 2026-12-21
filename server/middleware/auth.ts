import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken } from '../lib/crypto.js';
import { getDb } from '../db/database.js';
import { AppError } from '../lib/errors.js';
import type { AuthUser, UserRole } from '../../shared/types.js';

export const SESSION_COOKIE_NAME = 'cb_session';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

function loadAuthUserById(userId: string): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.role, u.full_name, u.restaurant_id,
              s.id AS student_id, s.campus_id, s.hostel_id,
              tp.id AS tiffin_provider_id
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN tiffin_providers tp ON tp.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as
    | {
        id: string;
        email: string;
        role: UserRole;
        full_name: string;
        restaurant_id: string | null;
        student_id: string | null;
        tiffin_provider_id: string | null;
        campus_id: string | null;
        hostel_id: string | null;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    fullName: row.full_name,
    studentId: row.student_id,
    restaurantId: row.restaurant_id,
    tiffinProviderId: row.tiffin_provider_id,
    campusId: row.campus_id,
    hostelId: row.hostel_id,
  };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = loadAuthUserById(payload.sub);
      if (user) req.authUser = user;
    }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    return next(
      new AppError(401, 'UNAUTHORIZED', 'Authentication required to access this resource.', {
        nextStep: 'Sign in using your account or a demo role account.',
      })
    );
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return next(
      new AppError(401, 'SESSION_EXPIRED', 'Your session has expired or is invalid.', {
        nextStep: 'Please sign in again.',
      })
    );
  }
  const user = loadAuthUserById(payload.sub);
  if (!user) {
    return next(new AppError(401, 'USER_NOT_FOUND', 'Account no longer exists.'));
  }
  req.authUser = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          `Access denied. This action requires role: ${allowedRoles.join(' or ')}.`,
          { nextStep: 'Switch to an authorized demo role account to view this dashboard.' }
        )
      );
    }
    next();
  };
}
