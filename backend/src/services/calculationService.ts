import { ComputedTotals, LineItemInput } from '../types/index.ts';
import { AppError } from '../utils/apiResponse.ts';

const roundCurrency = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateDocumentTotals(
  items: LineItemInput[],
  orderDiscount = 0,
  taxRate = 0
): ComputedTotals {
  let subtotal = 0;
  let itemDiscountTotal = 0;

  for (const item of items) {
    const lineGross = roundCurrency(item.quantity * item.unitPrice);
    const lineDiscount = roundCurrency(item.discountAmount ?? 0);
    if (lineDiscount > lineGross) {
      throw new AppError(
        400,
        'INVALID_DISCOUNT',
        `Line discount exceeds gross subtotal for product ${item.productId}`
      );
    }
    subtotal = roundCurrency(subtotal + lineGross);
    itemDiscountTotal = roundCurrency(itemDiscountTotal + lineDiscount);
  }

  const discountTotal = roundCurrency(itemDiscountTotal + orderDiscount);
  if (discountTotal > subtotal) {
    throw new AppError(
      400,
      'INVALID_DISCOUNT',
      'Total discount cannot exceed order subtotal.'
    );
  }

  const taxableBase = roundCurrency(subtotal - discountTotal);
  const taxAmount = roundCurrency((taxableBase * taxRate) / 100);
  const grandTotal = roundCurrency(taxableBase + taxAmount);

  return {
    subtotal,
    discountTotal,
    taxRate,
    taxAmount,
    grandTotal,
  };
}
