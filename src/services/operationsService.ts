import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Customer,
  OrderLineItem,
  PaymentStatus,
  Purchase,
  PurchaseStatus,
  Sale,
} from '../types/domain';

function tsToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

function generateDocumentNumber(prefix: 'PO' | 'INV'): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

const roundCurrency = (v: number) =>
  Math.round((v + Number.EPSILON) * 100) / 100;

// -----------------------------------------------------------------------------
// Customers
// -----------------------------------------------------------------------------
export async function listCustomers(): Promise<Customer[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customers'), orderBy('name', 'asc'), limit(250))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: raw.name,
        email: raw.email || '',
        phone: raw.phone || '',
        address: raw.address || '',
        city: raw.city || '',
        customerType: raw.customerType || 'retail',
        notes: raw.notes || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'customers');
  }
}

export async function saveCustomer(
  uid: string,
  payload: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const fields = {
    name: payload.name.trim(),
    email: payload.email?.trim() || '',
    phone: payload.phone?.trim() || '',
    address: payload.address?.trim() || '',
    city: payload.city?.trim() || '',
    customerType: payload.customerType,
    notes: payload.notes?.trim() || '',
    updatedAt: serverTimestamp(),
  };

  if (payload.id) {
    try {
      await updateDoc(doc(db, 'customers', payload.id), fields);
      return payload.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `customers/${payload.id}`);
    }
  } else {
    const ref = doc(collection(db, 'customers'));
    try {
      await setDoc(ref, {
        ...fields,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'customers');
    }
  }
}

export async function removeCustomer(customerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customers/${customerId}`);
  }
}

// -----------------------------------------------------------------------------
// Purchases
// -----------------------------------------------------------------------------
export async function listPurchases(): Promise<Purchase[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        purchaseNumber: raw.purchaseNumber,
        supplierId: raw.supplierId,
        supplierName: raw.supplierName,
        status: raw.status,
        paymentStatus: raw.paymentStatus,
        items: (raw.items || []) as OrderLineItem[],
        subtotal: Number(raw.subtotal) || 0,
        discount: Number(raw.discount) || 0,
        taxAmount: Number(raw.taxAmount) || 0,
        totalAmount: Number(raw.totalAmount) || 0,
        paidAmount: Number(raw.paidAmount) || 0,
        stockApplied: Boolean(raw.stockApplied),
        notes: raw.notes || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'purchases');
  }
}

export async function createPurchaseOrder(params: {
  supplierId: string;
  supplierName: string;
  status: PurchaseStatus;
  paymentStatus: PaymentStatus;
  items: OrderLineItem[];
  discount: number;
  taxRate: number;
  paidAmount: number;
  notes?: string;
  uid: string;
  performerName: string;
}): Promise<string> {
  if (params.items.length === 0) {
    throw new Error('Add at least one product to the purchase order.');
  }

  const subtotal = roundCurrency(
    params.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  const discount = roundCurrency(Math.max(0, params.discount));
  if (discount > subtotal) {
    throw new Error('Discount cannot exceed purchase subtotal.');
  }
  const taxable = roundCurrency(subtotal - discount);
  const taxAmount = roundCurrency((taxable * Math.max(0, params.taxRate)) / 100);
  const totalAmount = roundCurrency(taxable + taxAmount);
  const paidAmount =
    params.paymentStatus === 'paid'
      ? totalAmount
      : params.paymentStatus === 'unpaid'
        ? 0
        : roundCurrency(Math.min(totalAmount, Math.max(0, params.paidAmount)));

  const purchaseRef = doc(collection(db, 'purchases'));
  const purchaseNumber = generateDocumentNumber('PO');
  const applyImmediately = params.status === 'received';

  try {
    await runTransaction(db, async (tx) => {
      const productSnaps = [];
      if (applyImmediately) {
        for (const item of params.items) {
          const pRef = doc(db, 'products', item.productId);
          const pSnap = await tx.get(pRef);
          if (!pSnap.exists()) {
            throw new Error(`Product ${item.productName} no longer exists.`);
          }
          productSnaps.push({ ref: pRef, snap: pSnap, item });
        }
      }

      tx.set(purchaseRef, {
        purchaseNumber,
        supplierId: params.supplierId,
        supplierName: params.supplierName,
        status: params.status,
        paymentStatus: params.paymentStatus,
        items: params.items,
        subtotal,
        discount,
        taxAmount,
        totalAmount,
        paidAmount,
        stockApplied: applyImmediately,
        notes: params.notes?.trim() || '',
        createdBy: params.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (applyImmediately) {
        for (const { ref, snap, item } of productSnaps) {
          const prevStock = Number(snap.data().currentStock) || 0;
          const newStock = prevStock + item.quantity;
          tx.update(ref, {
            currentStock: newStock,
            updatedAt: serverTimestamp(),
          });

          const mvRef = doc(collection(db, 'stockMovements'));
          tx.set(mvRef, {
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            movementType: 'purchase_received',
            quantityDelta: item.quantity,
            previousStock: prevStock,
            newStock,
            reference: purchaseNumber,
            notes: `Received from ${params.supplierName}`,
            performedBy: params.uid,
            performedByName: params.performerName,
            createdAt: serverTimestamp(),
          });
        }
      }

      const notifRef = doc(collection(db, 'notifications'));
      tx.set(notifRef, {
        type: 'new_purchase',
        title: `Purchase order ${purchaseNumber}`,
        message: `${params.supplierName} · ${params.status.toUpperCase()} · $${totalAmount.toFixed(2)}`,
        targetRole: 'manager',
        isRead: false,
        relatedEntityId: purchaseRef.id,
        createdAt: serverTimestamp(),
      });
    });

    return purchaseRef.id;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, 'purchases');
  }
}

export async function receivePurchaseOrder(
  purchaseId: string,
  uid: string,
  performerName: string
): Promise<void> {
  const purchaseRef = doc(db, 'purchases', purchaseId);

  try {
    await runTransaction(db, async (tx) => {
      const pOrderSnap = await tx.get(purchaseRef);
      if (!pOrderSnap.exists()) {
        throw new Error('Purchase order not found.');
      }

      const order = pOrderSnap.data();
      if (order.stockApplied || order.status === 'received') {
        throw new Error('Stock has already been received for this purchase order.');
      }
      if (order.status === 'cancelled') {
        throw new Error('Cancelled purchase orders cannot be received.');
      }

      const items = (order.items || []) as OrderLineItem[];
      const productSnaps = [];
      for (const item of items) {
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) {
          throw new Error(`Product ${item.productName} no longer exists.`);
        }
        productSnaps.push({ ref: prodRef, snap: prodSnap, item });
      }

      for (const { ref, snap, item } of productSnaps) {
        const prevStock = Number(snap.data().currentStock) || 0;
        const newStock = prevStock + item.quantity;
        tx.update(ref, {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });

        const mvRef = doc(collection(db, 'stockMovements'));
        tx.set(mvRef, {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          movementType: 'purchase_received',
          quantityDelta: item.quantity,
          previousStock: prevStock,
          newStock,
          reference: String(order.purchaseNumber),
          notes: `Purchase received from ${order.supplierName}`,
          performedBy: uid,
          performedByName: performerName,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(purchaseRef, {
        status: 'received',
        stockApplied: true,
        updatedAt: serverTimestamp(),
      });

      const notifRef = doc(collection(db, 'notifications'));
      tx.set(notifRef, {
        type: 'new_purchase',
        title: `Stock received: ${order.purchaseNumber}`,
        message: `Inventory updated from ${order.supplierName}.`,
        targetRole: 'all',
        isRead: false,
        relatedEntityId: purchaseId,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchaseId}`);
  }
}

export async function updatePurchaseOrderStatus(
  purchaseId: string,
  updates: {
    status?: PurchaseStatus;
    paymentStatus?: PaymentStatus;
    paidAmount?: number;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'purchases', purchaseId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchaseId}`);
  }
}

// -----------------------------------------------------------------------------
// Sales & Invoices
// -----------------------------------------------------------------------------
export async function listSales(): Promise<Sale[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(250))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        invoiceNumber: raw.invoiceNumber,
        customerId: raw.customerId,
        customerName: raw.customerName,
        status: raw.status,
        paymentMethod: raw.paymentMethod,
        paymentStatus: raw.paymentStatus,
        items: (raw.items || []) as OrderLineItem[],
        subtotal: Number(raw.subtotal) || 0,
        discount: Number(raw.discount) || 0,
        taxAmount: Number(raw.taxAmount) || 0,
        totalAmount: Number(raw.totalAmount) || 0,
        paidAmount: Number(raw.paidAmount) || 0,
        notes: raw.notes || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sales');
  }
}

export async function createSaleOrder(params: {
  customerId: string;
  customerName: string;
  paymentMethod: Sale['paymentMethod'];
  paymentStatus: PaymentStatus;
  items: OrderLineItem[];
  discount: number;
  taxRate: number;
  paidAmount: number;
  notes?: string;
  uid: string;
  performerName: string;
}): Promise<{ saleId: string; invoiceNumber: string }> {
  if (params.items.length === 0) {
    throw new Error('Add at least one product to complete the sale.');
  }

  // Merge duplicate product rows to validate aggregate stock accurately
  const requiredByProduct = new Map<string, number>();
  for (const item of params.items) {
    requiredByProduct.set(
      item.productId,
      (requiredByProduct.get(item.productId) || 0) + item.quantity
    );
  }

  const subtotal = roundCurrency(
    params.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  const discount = roundCurrency(Math.max(0, params.discount));
  if (discount > subtotal) {
    throw new Error('Discount cannot exceed subtotal.');
  }
  const taxable = roundCurrency(subtotal - discount);
  const taxAmount = roundCurrency((taxable * Math.max(0, params.taxRate)) / 100);
  const totalAmount = roundCurrency(taxable + taxAmount);
  const paidAmount =
    params.paymentStatus === 'paid'
      ? totalAmount
      : params.paymentStatus === 'unpaid'
        ? 0
        : roundCurrency(Math.min(totalAmount, Math.max(0, params.paidAmount)));

  const saleRef = doc(collection(db, 'sales'));
  const invoiceNumber = generateDocumentNumber('INV');

  try {
    await runTransaction(db, async (tx) => {
      const productMap = new Map<
        string,
        {
          ref: ReturnType<typeof doc>;
          prevStock: number;
          minStock: number;
          name: string;
          sku: string;
        }
      >();

      // Read phase
      for (const [productId, totalQty] of requiredByProduct.entries()) {
        const pRef = doc(db, 'products', productId);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) {
          throw new Error('One of the selected products no longer exists.');
        }
        const data = pSnap.data();
        const prevStock = Number(data.currentStock) || 0;
        const name = String(data.name || 'Product');
        if (prevStock < totalQty) {
          throw new Error(
            `Insufficient stock for ${name}. Available: ${prevStock}, requested: ${totalQty}.`
          );
        }
        productMap.set(productId, {
          ref: pRef,
          prevStock,
          minStock: Number(data.minimumStockLevel) || 0,
          name,
          sku: String(data.sku || ''),
        });
      }

      // Write phase
      tx.set(saleRef, {
        invoiceNumber,
        customerId: params.customerId,
        customerName: params.customerName,
        status: 'completed',
        paymentMethod: params.paymentMethod,
        paymentStatus: params.paymentStatus,
        items: params.items,
        subtotal,
        discount,
        taxAmount,
        totalAmount,
        paidAmount,
        notes: params.notes?.trim() || '',
        createdBy: params.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const [productId, totalQty] of requiredByProduct.entries()) {
        const info = productMap.get(productId)!;
        const newStock = info.prevStock - totalQty;

        tx.update(info.ref, {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });

        const mvRef = doc(collection(db, 'stockMovements'));
        tx.set(mvRef, {
          productId,
          productName: info.name,
          sku: info.sku,
          movementType: 'sales_deduction',
          quantityDelta: -totalQty,
          previousStock: info.prevStock,
          newStock,
          reference: invoiceNumber,
          notes: `Sold to ${params.customerName}`,
          performedBy: params.uid,
          performedByName: params.performerName,
          createdAt: serverTimestamp(),
        });

        if (newStock === 0) {
          const outRef = doc(collection(db, 'notifications'));
          tx.set(outRef, {
            type: 'out_of_stock',
            title: `Out of stock: ${info.name}`,
            message: `SKU ${info.sku} reached 0 units after ${invoiceNumber}.`,
            targetRole: 'all',
            isRead: false,
            relatedEntityId: productId,
            createdAt: serverTimestamp(),
          });
        } else if (newStock <= info.minStock && info.prevStock > info.minStock) {
          const lowRef = doc(collection(db, 'notifications'));
          tx.set(lowRef, {
            type: 'low_stock',
            title: `Low stock warning: ${info.name}`,
            message: `SKU ${info.sku} dropped to ${newStock} units (minimum: ${info.minStock}).`,
            targetRole: 'all',
            isRead: false,
            relatedEntityId: productId,
            createdAt: serverTimestamp(),
          });
        }
      }

      const saleNotifRef = doc(collection(db, 'notifications'));
      tx.set(saleNotifRef, {
        type: 'new_sale',
        title: `New sale ${invoiceNumber}`,
        message: `${params.customerName} · $${totalAmount.toFixed(2)} (${params.paymentStatus})`,
        targetRole: 'all',
        isRead: false,
        relatedEntityId: saleRef.id,
        createdAt: serverTimestamp(),
      });
    });

    return { saleId: saleRef.id, invoiceNumber };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, 'sales');
  }
}

export async function updateSalePayment(
  saleId: string,
  invoiceNumber: string,
  paymentStatus: PaymentStatus,
  paidAmount: number
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'sales', saleId);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Invoice record not found.');
      }
      tx.update(ref, {
        paymentStatus,
        paidAmount: roundCurrency(Math.max(0, paidAmount)),
        updatedAt: serverTimestamp(),
      });
      if (paymentStatus === 'paid') {
        const notifRef = doc(collection(db, 'notifications'));
        tx.set(notifRef, {
          type: 'payment_received',
          title: `Payment received: ${invoiceNumber}`,
          message: `Invoice ${invoiceNumber} marked as paid ($${paidAmount.toFixed(2)}).`,
          targetRole: 'all',
          isRead: false,
          relatedEntityId: saleId,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `sales/${saleId}`);
  }
}

export async function cancelSaleOrder(
  saleId: string,
  uid: string,
  performerName: string
): Promise<void> {
  const saleRef = doc(db, 'sales', saleId);
  try {
    await runTransaction(db, async (tx) => {
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) {
        throw new Error('Sale not found.');
      }
      const saleData = saleSnap.data();
      if (saleData.status === 'cancelled') {
        throw new Error('This sale has already been cancelled.');
      }
      const items = (saleData.items || []) as OrderLineItem[];
      const productSnaps = [];
      for (const item of items) {
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);
        if (prodSnap.exists()) {
          productSnaps.push({ ref: prodRef, snap: prodSnap, item });
        }
      }

      for (const { ref, snap, item } of productSnaps) {
        const prevStock = Number(snap.data().currentStock) || 0;
        const newStock = prevStock + item.quantity;
        tx.update(ref, {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });

        const mvRef = doc(collection(db, 'stockMovements'));
        tx.set(mvRef, {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          movementType: 'return',
          quantityDelta: item.quantity,
          previousStock: prevStock,
          newStock,
          reference: `${saleData.invoiceNumber} (Cancelled)`,
          notes: 'Stock restored on sale cancellation',
          performedBy: uid,
          performedByName: performerName,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(saleRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `sales/${saleId}`);
  }
}
