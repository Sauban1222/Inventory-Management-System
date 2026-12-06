import { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../config/firebaseAdmin.ts';
import { resolveUserProfileFromFirestore } from '../services/authService.ts';
import { AuthenticatedUser, UserRole } from '../types/index.ts';
import { AppError } from '../utils/apiResponse.ts';

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is empty.'));
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const profile = await resolveUserProfileFromFirestore(decoded.uid, token);

    if (profile.accountStatus === 'inactive') {
      next(
        new AppError(
          403,
          'ACCOUNT_DISABLED',
          'Your account has been deactivated. Contact an administrator.'
        )
      );
      return;
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      emailVerified: Boolean(decoded.email_verified),
      name: profile.fullName ?? decoded.name ?? null,
      role: profile.role,
      accountStatus: profile.accountStatus,
      rawToken: token,
    };

    next();
  } catch {
    next(
      new AppError(401, 'INVALID_TOKEN', 'Session token is invalid or expired.')
    );
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.'
        )
      );
      return;
    }
    next();
  };
}
