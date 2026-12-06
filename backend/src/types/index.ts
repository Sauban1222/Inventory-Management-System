export type UserRole = 'super_admin' | 'manager' | 'staff';

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  role: UserRole;
  accountStatus: 'active' | 'inactive';
  rawToken: string;
}

export interface LineItemInput {
  productId: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
}

export interface ComputedTotals {
  subtotal: number;
  discountTotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
}
