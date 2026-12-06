import { UserRole } from './rbac';

export interface UserProfile {
  id: string;
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  employeeCode?: string;
  department?: string;
  jobTitle?: string;
  role: UserRole;
  accountStatus: 'active' | 'inactive';
  avatarUrl?: string;
  joiningDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BusinessSettings {
  id: string;
  businessName: string;
  businessEmail: string;
  phone: string;
  address: string;
  currency: string;
  defaultTaxRate: number;
  defaultPageSize: number;
  dateFormat: 'MMM dd, yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  setupCompleted: boolean;
  updatedAt?: string;
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export function computeStockStatus(
  currentStock: number,
  minimumStockLevel: number
): StockStatus {
  if (currentStock <= 0) return 'out_of_stock';
  if (currentStock <= minimumStockLevel) return 'low_stock';
  return 'in_stock';
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
  taxNumber?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  imageUrl?: string;
  categoryId: string;
  categoryName?: string;
  supplierId?: string;
  supplierName?: string;
  purchasePrice: number;
  sellingPrice: number;
  currentStock: number;
  minimumStockLevel: number;
  unit: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  customerType: 'retail' | 'wholesale' | 'enterprise';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderLineItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type PurchaseStatus = 'draft' | 'pending' | 'received' | 'cancelled';
export type PaymentStatus = 'paid' | 'unpaid' | 'partial';

export interface Purchase {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseStatus;
  paymentStatus: PaymentStatus;
  items: OrderLineItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  stockApplied: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  status: 'completed' | 'cancelled';
  paymentMethod: 'cash' | 'card' | 'bank_transfer' | 'credit';
  paymentStatus: PaymentStatus;
  items: OrderLineItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type StockMovementType =
  | 'purchase_received'
  | 'sales_deduction'
  | 'manual_addition'
  | 'manual_reduction'
  | 'return'
  | 'adjustment';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  movementType: StockMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reference: string;
  notes?: string;
  performedBy: string;
  performedByName: string;
  createdAt?: string;
}

export interface AppNotification {
  id: string;
  type:
    | 'low_stock'
    | 'out_of_stock'
    | 'new_sale'
    | 'new_purchase'
    | 'payment_received'
    | 'employee_activity'
    | 'system';
  title: string;
  message: string;
  targetRole: 'all' | UserRole;
  isRead: boolean;
  relatedEntityId?: string;
  createdAt?: string;
}
