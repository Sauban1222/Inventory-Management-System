import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().max(64).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const calculateTotalsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(128),
        quantity: z.number().int().positive().max(1000000),
        unitPrice: z.number().nonnegative().max(100000000),
        discountAmount: z.number().nonnegative().max(100000000).optional(),
      })
    )
    .min(1)
    .max(200),
  orderDiscount: z.number().nonnegative().max(100000000).default(0),
  taxRate: z.number().min(0).max(100).default(0),
});
