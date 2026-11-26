import type { NextFunction, Request, Response } from 'express';
import type { AccessibilityPreferences } from '../db/schema.ts';
import {
  logActivity,
  upsertFirebaseUser,
  verifyAuthSessionRecord,
} from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { hashIp, hashToken, verifySessionToken } from '../lib/security.ts';
import { extractClientIp } from './security.ts';

export type UserRole = 'admin' | 'coordinator' | 'analyst' | 'member';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: string;
  authProvider: string;
  accessibilityPrefs: AccessibilityPreferences;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function resolveUserFromToken(
  token: string
): Promise<AuthenticatedUser | null> {
  // 1. First-party PostgreSQL-backed session token
  if (token.startsWith('ktl_')) {
    const parsed = verifySessionToken(token);
    if (!parsed) {
      return null;
    }
    const user = await verifyAuthSessionRecord(hashToken(token), parsed.userId);
    return user;
  }

  // 2. Firebase ID token (Google Sign-In) synced to PostgreSQL
  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email;
  if (!email) {
    return null;
  }
  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim()
      ? decoded.name.trim()
      : email.split('@')[0];
  return upsertFirebaseUser(decoded.uid, email, displayName);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in required to access this resource.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Sign in required to access this resource.' });
    return;
  }

  try {
    const user = await resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'Your session has expired or is invalid.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'This account is currently suspended.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    res.status(401).json({ error: 'Unable to verify authentication token.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const user = await resolveUserFromToken(token);
        if (user && user.status === 'active') {
          req.authUser = user;
        }
      } catch {
        // Ignore invalid optional token
      }
    }
  }
  next();
};

export function requireRole(allowedRoles: UserRole[]) {
  return async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      await logActivity({
        actorId: req.authUser.id,
        actorEmail: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'rbac_access_denied',
        resource: req.path,
        severity: 'warning',
        ipHash: hashIp(extractClientIp(req)),
        details: { requiredRoles: allowedRoles },
      }).catch(() => undefined);

      res.status(403).json({
        error: 'You do not have permission to perform this action.',
      });
      return;
    }
    next();
  };
}
