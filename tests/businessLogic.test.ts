import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDocumentTotals } from '../backend/src/services/calculationService.ts';
import {
  calculateTotalsSchema,
  paginationQuerySchema,
} from '../backend/src/validators/common.ts';
import { computeStockStatus } from '../src/types/domain.ts';
import { PERMISSION_MATRIX, roleHasPermission } from '../src/types/rbac.ts';

test('calculateDocumentTotals computes subtotal, discounts, tax, and grandTotal accurately', () => {
  const result = calculateDocumentTotals(
    [
      { productId: 'p1', quantity: 3, unitPrice: 19.99, discountAmount: 2.0 },
      { productId: 'p2', quantity: 2, unitPrice: 50.0, discountAmount: 0 },
    ],
    5.0,
    8.25
  );

  // p1: 3 * 19.99 = 59.97; p2: 100.00 -> subtotal = 159.97
  // discounts: 2.00 + 5.00 = 7.00 -> taxableBase = 152.97
  // tax: 152.97 * 0.0825 = 12.620025 -> 12.62
  // grandTotal: 152.97 + 12.62 = 165.59
  assert.equal(result.subtotal, 159.97);
  assert.equal(result.discountTotal, 7);
  assert.equal(result.taxRate, 8.25);
  assert.equal(result.taxAmount, 12.62);
  assert.equal(result.grandTotal, 165.59);
});

test('calculateDocumentTotals rejects line discount exceeding line gross', () => {
  assert.throws(
    () =>
      calculateDocumentTotals([
        { productId: 'p1', quantity: 1, unitPrice: 25, discountAmount: 30 },
      ]),
    (err: unknown) =>
      err instanceof Error && err.message.includes('Line discount exceeds gross subtotal')
  );
});

test('calculateDocumentTotals rejects total discount exceeding subtotal', () => {
  assert.throws(
    () =>
      calculateDocumentTotals(
        [{ productId: 'p1', quantity: 2, unitPrice: 20, discountAmount: 10 }],
        35,
        0
      ),
    (err: unknown) =>
      err instanceof Error &&
      err.message.includes('Total discount cannot exceed order subtotal')
  );
});

test('computeStockStatus handles out_of_stock, low_stock, and in_stock thresholds', () => {
  assert.equal(computeStockStatus(-5, 10), 'out_of_stock');
  assert.equal(computeStockStatus(0, 10), 'out_of_stock');
  assert.equal(computeStockStatus(1, 10), 'low_stock');
  assert.equal(computeStockStatus(10, 10), 'low_stock');
  assert.equal(computeStockStatus(11, 10), 'in_stock');
});

test('RBAC permission matrix enforces strict role boundaries', () => {
  assert.equal(roleHasPermission('super_admin', 'employees:manage'), true);
  assert.equal(roleHasPermission('super_admin', 'settings:business'), true);

  assert.equal(roleHasPermission('manager', 'products:manage'), true);
  assert.equal(roleHasPermission('manager', 'purchases:manage'), true);
  assert.equal(roleHasPermission('manager', 'employees:manage'), false);
  assert.equal(roleHasPermission('manager', 'settings:business'), false);

  assert.equal(roleHasPermission('staff', 'sales:create'), true);
  assert.equal(roleHasPermission('staff', 'inventory:view'), true);
  assert.equal(roleHasPermission('staff', 'products:manage'), false);
  assert.equal(roleHasPermission('staff', 'purchases:view'), false);
  assert.equal(roleHasPermission('staff', 'reports:export'), false);

  assert.ok(PERMISSION_MATRIX.super_admin.size > PERMISSION_MATRIX.manager.size);
  assert.ok(PERMISSION_MATRIX.manager.size > PERMISSION_MATRIX.staff.size);
});

test('Zod request validators enforce bounds and defaults', () => {
  const pageParsed = paginationQuerySchema.parse({});
  assert.equal(pageParsed.page, 1);
  assert.equal(pageParsed.limit, 20);
  assert.equal(pageParsed.sortOrder, 'desc');

  assert.throws(() =>
    calculateTotalsSchema.parse({
      items: [],
      orderDiscount: 0,
      taxRate: 0,
    })
  );

  assert.throws(() =>
    calculateTotalsSchema.parse({
      items: [{ productId: 'p1', quantity: -1, unitPrice: 10 }],
      orderDiscount: 0,
      taxRate: 0,
    })
  );
});
