import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { StockMovement, StockMovementType } from '../types/domain';

function tsToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export async function listStockMovements(maxRows = 200): Promise<StockMovement[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'stockMovements'),
        orderBy('createdAt', 'desc'),
        limit(maxRows)
      )
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        productId: raw.productId,
        productName: raw.productName,
        sku: raw.sku,
        movementType: raw.movementType,
        quantityDelta: Number(raw.quantityDelta) || 0,
        previousStock: Number(raw.previousStock) || 0,
        newStock: Number(raw.newStock) || 0,
        reference: raw.reference,
        notes: raw.notes || '',
        performedBy: raw.performedBy,
        performedByName: raw.performedByName,
        createdAt: tsToIso(raw.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stockMovements');
  }
}

export async function adjustProductStock(params: {
  productId: string;
  movementType: Exclude<StockMovementType, 'purchase_received' | 'sales_deduction'>;
  quantity: number;
  direction: 'add' | 'subtract' | 'set';
  reference: string;
  notes?: string;
  performedBy: string;
  performedByName: string;
}): Promise<{ previousStock: number; newStock: number }> {
  if (!Number.isFinite(params.quantity) || params.quantity < 0) {
    throw new Error('Quantity must be a non-negative number.');
  }
  if (params.direction !== 'set' && params.quantity === 0) {
    throw new Error('Adjustment quantity must be greater than zero.');
  }

  const productRef = doc(db, 'products', params.productId);
  const movementRef = doc(collection(db, 'stockMovements'));

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) {
        throw new Error('Selected product was not found.');
      }

      const data = snap.data();
      const previousStock = Number(data.currentStock) || 0;
      const minStock = Number(data.minimumStockLevel) || 0;
      const productName = String(data.name || 'Product');
      const sku = String(data.sku || '');

      let newStock = previousStock;
      if (params.direction === 'add') {
        newStock = previousStock + params.quantity;
      } else if (params.direction === 'subtract') {
        newStock = previousStock - params.quantity;
      } else {
        newStock = params.quantity;
      }

      if (newStock < 0) {
        throw new Error(
          `Insufficient stock for ${productName}. Available: ${previousStock}.`
        );
      }

      const quantityDelta = newStock - previousStock;

      tx.update(productRef, {
        currentStock: newStock,
        updatedAt: serverTimestamp(),
      });

      tx.set(movementRef, {
        productId: params.productId,
        productName,
        sku,
        movementType: params.movementType,
        quantityDelta,
        previousStock,
        newStock,
        reference: params.reference.trim() || 'Manual Stock Adjustment',
        notes: params.notes?.trim() || '',
        performedBy: params.performedBy,
        performedByName: params.performedByName,
        createdAt: serverTimestamp(),
      });

      if (newStock === 0) {
        const notifRef = doc(collection(db, 'notifications'));
        tx.set(notifRef, {
          type: 'out_of_stock',
          title: `Out of stock: ${productName}`,
          message: `SKU ${sku} has reached 0 units after ${params.reference.trim() || 'stock adjustment'}.`,
          targetRole: 'all',
          isRead: false,
          relatedEntityId: params.productId,
          createdAt: serverTimestamp(),
        });
      } else if (newStock <= minStock && previousStock > minStock) {
        const notifRef = doc(collection(db, 'notifications'));
        tx.set(notifRef, {
          type: 'low_stock',
          title: `Low stock alert: ${productName}`,
          message: `SKU ${sku} is down to ${newStock} units (minimum threshold: ${minStock}).`,
          targetRole: 'all',
          isRead: false,
          relatedEntityId: params.productId,
          createdAt: serverTimestamp(),
        });
      }

      return { previousStock, newStock };
    });

    return result;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `products/${params.productId}`);
  }
}
