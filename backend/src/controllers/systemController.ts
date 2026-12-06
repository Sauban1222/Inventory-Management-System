import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.ts';
import { calculateDocumentTotals } from '../services/calculationService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';
import { calculateTotalsSchema } from '../validators/common.ts';

export function getHealth(_req: Request, res: Response) {
  return sendSuccess(res, {
    service: 'NexStock API',
    status: 'operational',
    timestamp: new Date().toISOString(),
  });
}

export function getSession(req: AuthRequest, res: Response) {
  return sendSuccess(res, {
    uid: req.user?.uid,
    email: req.user?.email,
    name: req.user?.name,
    role: req.user?.role,
    accountStatus: req.user?.accountStatus,
  });
}

export function postCalculateTotals(req: AuthRequest, res: Response) {
  const parsed = calculateTotalsSchema.parse(req.body);
  const totals = calculateDocumentTotals(
    parsed.items,
    parsed.orderDiscount,
    parsed.taxRate
  );
  return sendSuccess(res, totals);
}
