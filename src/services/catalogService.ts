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
  where,
} from 'firebase/firestore';
import { apiClient } from '../lib/apiClient';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Category, Product, Supplier } from '../types/domain';

function tsToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export async function uploadImageFile(file: File): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only PNG, JPEG, and WebP images are supported.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image size must not exceed 2 MB.');
  }

  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const response = await apiClient.post<{
    success: boolean;
    data: { url: string };
  }>('/uploads/image', {
    filename: file.name,
    mimeType: file.type,
    base64Data,
  });

  return response.data.data.url;
}

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------
export async function listCategories(): Promise<Category[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'categories'), orderBy('name', 'asc'), limit(200))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: raw.name,
        description: raw.description || '',
        imageUrl: raw.imageUrl || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function saveCategory(
  uid: string,
  payload: { id?: string; name: string; description?: string; imageUrl?: string }
): Promise<string> {
  const cleanName = payload.name.trim();
  if (payload.id) {
    const ref = doc(db, 'categories', payload.id);
    try {
      await updateDoc(ref, {
        name: cleanName,
        description: payload.description?.trim() || '',
        imageUrl: payload.imageUrl?.trim() || '',
        updatedAt: serverTimestamp(),
      });
      return payload.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `categories/${payload.id}`);
    }
  } else {
    const ref = doc(collection(db, 'categories'));
    try {
      await setDoc(ref, {
        name: cleanName,
        description: payload.description?.trim() || '',
        imageUrl: payload.imageUrl?.trim() || '',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'categories');
    }
  }
}

export async function removeCategory(categoryId: string): Promise<void> {
  try {
    const assigned = await getDocs(
      query(
        collection(db, 'products'),
        where('categoryId', '==', categoryId),
        limit(5)
      )
    );
    if (!assigned.empty) {
      throw new Error(
        `Cannot delete category while ${assigned.size}+ product(s) are assigned to it. Reassign those products first.`
      );
    }
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot delete category')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

// -----------------------------------------------------------------------------
// Suppliers
// -----------------------------------------------------------------------------
export async function listSuppliers(): Promise<Supplier[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'suppliers'), orderBy('companyName', 'asc'), limit(200))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: raw.name,
        companyName: raw.companyName,
        email: raw.email,
        phone: raw.phone || '',
        address: raw.address || '',
        city: raw.city || '',
        country: raw.country || '',
        taxNumber: raw.taxNumber || '',
        notes: raw.notes || '',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'suppliers');
  }
}

export async function saveSupplier(
  uid: string,
  payload: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const fields = {
    name: payload.name.trim(),
    companyName: payload.companyName.trim(),
    email: payload.email.trim(),
    phone: payload.phone?.trim() || '',
    address: payload.address?.trim() || '',
    city: payload.city?.trim() || '',
    country: payload.country?.trim() || '',
    taxNumber: payload.taxNumber?.trim() || '',
    notes: payload.notes?.trim() || '',
    updatedAt: serverTimestamp(),
  };

  if (payload.id) {
    try {
      await updateDoc(doc(db, 'suppliers', payload.id), fields);
      return payload.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suppliers/${payload.id}`);
    }
  } else {
    const ref = doc(collection(db, 'suppliers'));
    try {
      await setDoc(ref, {
        ...fields,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'suppliers');
    }
  }
}

export async function removeSupplier(supplierId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suppliers', supplierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplierId}`);
  }
}

// -----------------------------------------------------------------------------
// Products
// -----------------------------------------------------------------------------
export async function listProducts(): Promise<Product[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'products'), orderBy('name', 'asc'), limit(250))
    );
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        name: raw.name,
        sku: raw.sku,
        barcode: raw.barcode || '',
        description: raw.description || '',
        imageUrl: raw.imageUrl || '',
        categoryId: raw.categoryId,
        categoryName: raw.categoryName || '',
        supplierId: raw.supplierId || '',
        supplierName: raw.supplierName || '',
        purchasePrice: Number(raw.purchasePrice) || 0,
        sellingPrice: Number(raw.sellingPrice) || 0,
        currentStock: Number(raw.currentStock) || 0,
        minimumStockLevel: Number(raw.minimumStockLevel) || 0,
        unit: raw.unit || 'pcs',
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function saveProduct(
  uid: string,
  performerName: string,
  payload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const cleanSku = payload.sku.trim().toUpperCase();

  // Enforce unique SKU
  const duplicateSnap = await getDocs(
    query(collection(db, 'products'), where('sku', '==', cleanSku), limit(2))
  );
  const conflict = duplicateSnap.docs.find((d) => d.id !== payload.id);
  if (conflict) {
    throw new Error(`SKU "${cleanSku}" is already assigned to another product.`);
  }

  if (payload.currentStock < 0 || payload.minimumStockLevel < 0) {
    throw new Error('Stock quantities cannot be negative.');
  }

  const baseFields = {
    name: payload.name.trim(),
    sku: cleanSku,
    barcode: payload.barcode?.trim() || '',
    description: payload.description?.trim() || '',
    imageUrl: payload.imageUrl?.trim() || '',
    categoryId: payload.categoryId,
    categoryName: payload.categoryName || '',
    supplierId: payload.supplierId || '',
    supplierName: payload.supplierName || '',
    purchasePrice: Number(payload.purchasePrice),
    sellingPrice: Number(payload.sellingPrice),
    minimumStockLevel: Number(payload.minimumStockLevel),
    unit: payload.unit.trim() || 'pcs',
  };

  if (payload.id) {
    const productRef = doc(db, 'products', payload.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(productRef);
        if (!snap.exists()) {
          throw new Error('Product no longer exists.');
        }
        const prevStock = Number(snap.data().currentStock) || 0;
        const nextStock = Number(payload.currentStock);

        tx.update(productRef, {
          ...baseFields,
          currentStock: nextStock,
          updatedAt: serverTimestamp(),
        });

        if (nextStock !== prevStock) {
          const movementRef = doc(collection(db, 'stockMovements'));
          tx.set(movementRef, {
            productId: payload.id,
            productName: baseFields.name,
            sku: cleanSku,
            movementType: 'adjustment',
            quantityDelta: nextStock - prevStock,
            previousStock: prevStock,
            newStock: nextStock,
            reference: 'Product Edit Adjustment',
            notes: 'Stock modified during product catalog update',
            performedBy: uid,
            performedByName: performerName,
            createdAt: serverTimestamp(),
          });
        }
      });
      return payload.id;
    } catch (error) {
      if (error instanceof Error && !error.message.includes('permission')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `products/${payload.id}`);
    }
  } else {
    const productRef = doc(collection(db, 'products'));
    try {
      await runTransaction(db, async (tx) => {
        const initialStock = Number(payload.currentStock);
        tx.set(productRef, {
          ...baseFields,
          currentStock: initialStock,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (initialStock > 0) {
          const movementRef = doc(collection(db, 'stockMovements'));
          tx.set(movementRef, {
            productId: productRef.id,
            productName: baseFields.name,
            sku: cleanSku,
            movementType: 'manual_addition',
            quantityDelta: initialStock,
            previousStock: 0,
            newStock: initialStock,
            reference: 'Initial Opening Stock',
            notes: 'Initial catalog entry',
            performedBy: uid,
            performedByName: performerName,
            createdAt: serverTimestamp(),
          });
        }
      });
      return productRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'products');
    }
  }
}

export async function removeProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}
