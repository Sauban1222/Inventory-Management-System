import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { OrderLineItem } from '../types/domain';
import { UserRole } from '../types/rbac';

export interface SeedResult {
  categories: number;
  suppliers: number;
  products: number;
  customers: number;
  purchases: number;
  sales: number;
  movements: number;
  notifications: number;
  employees: number;
  alreadyPopulated: boolean;
}

export async function seedSampleWorkspaceData(params: {
  uid: string;
  performerName: string;
  userRole: UserRole;
  userEmail: string;
  force?: boolean;
}): Promise<SeedResult> {
  try {
    if (!params.force) {
      const existingProducts = await getCountFromServer(
        collection(db, 'products')
      );
      if (existingProducts.data().count > 0) {
        return {
          categories: 0,
          suppliers: 0,
          products: 0,
          customers: 0,
          purchases: 0,
          sales: 0,
          movements: 0,
          notifications: 0,
          employees: 0,
          alreadyPopulated: true,
        };
      }
    }

    const nowTs = serverTimestamp();

    const categories = [
      {
        id: 'seed_cat_computing',
        name: 'Computing & Displays',
        description: 'Workstations, commercial monitors, and dock hubs',
      },
      {
        id: 'seed_cat_networking',
        name: 'Networking Hardware',
        description: 'Managed switches, enterprise routers, and access points',
      },
      {
        id: 'seed_cat_peripherals',
        name: 'Office Peripherals',
        description: 'Keyboards, ergonomic mice, webcams, and headsets',
      },
      {
        id: 'seed_cat_storage',
        name: 'Power & Storage',
        description: 'NVMe drives, NAS enclosures, and UPS battery backups',
      },
    ];

    const suppliers = [
      {
        id: 'seed_sup_apex',
        name: 'Marcus Vance',
        companyName: 'Apex Hardware Distribution',
        email: 'orders@apexhardware.example',
        phone: '+1 (415) 555-0142',
        address: '480 Townsend St, Suite 300',
        city: 'San Francisco',
        country: 'USA',
        taxNumber: 'US-94-3829104',
        notes: 'Primary enterprise display and workstation distributor.',
      },
      {
        id: 'seed_sup_northstar',
        name: 'Claire Lin',
        companyName: 'NorthStar Peripherals Co.',
        email: 'supply@northstarperipherals.example',
        phone: '+1 (206) 555-0189',
        address: '1200 Western Ave',
        city: 'Seattle',
        country: 'USA',
        taxNumber: 'US-91-7741022',
        notes: 'Fast-turnaround accessories and input devices.',
      },
      {
        id: 'seed_sup_meridian',
        name: 'David Okafor',
        companyName: 'Meridian Network Supply',
        email: 'procurement@meridiannet.example',
        phone: '+1 (512) 555-0164',
        address: '820 Congress Ave',
        city: 'Austin',
        country: 'USA',
        taxNumber: 'US-74-5102938',
        notes: 'Managed switching, fiber transceivers, and UPS units.',
      },
    ];

    const products = [
      {
        id: 'seed_prod_mon27',
        name: 'ProView 27" 4K IPS Monitor',
        sku: 'MON-PV27-4K',
        barcode: '890142500101',
        description: 'Factory-calibrated UHD display with USB-C 90W delivery.',
        categoryId: 'seed_cat_computing',
        categoryName: 'Computing & Displays',
        supplierId: 'seed_sup_apex',
        supplierName: 'Apex Hardware Distribution',
        purchasePrice: 310,
        sellingPrice: 449,
        currentStock: 28,
        minimumStockLevel: 8,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_dock',
        name: 'Thunderbolt 4 Pro Dock',
        sku: 'DCK-TB4-PRO',
        barcode: '890142500102',
        description: '12-port aluminum workstation dock with dual 4K output.',
        categoryId: 'seed_cat_computing',
        categoryName: 'Computing & Displays',
        supplierId: 'seed_sup_apex',
        supplierName: 'Apex Hardware Distribution',
        purchasePrice: 145,
        sellingPrice: 229,
        currentStock: 6,
        minimumStockLevel: 10,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_sw24',
        name: 'NetCore 24-Port PoE+ Managed Switch',
        sku: 'NET-SW24-POE',
        barcode: '890142500201',
        description: 'Layer-2+ gigabit PoE switch with 4x 10G SFP+ uplinks.',
        categoryId: 'seed_cat_networking',
        categoryName: 'Networking Hardware',
        supplierId: 'seed_sup_meridian',
        supplierName: 'Meridian Network Supply',
        purchasePrice: 265,
        sellingPrice: 395,
        currentStock: 14,
        minimumStockLevel: 5,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_ap6',
        name: 'MeshWave Wi-Fi 6E Ceiling AP',
        sku: 'NET-AP6E-PRO',
        barcode: '890142500202',
        description: 'Tri-band enterprise access point supporting 250+ clients.',
        categoryId: 'seed_cat_networking',
        categoryName: 'Networking Hardware',
        supplierId: 'seed_sup_meridian',
        supplierName: 'Meridian Network Supply',
        purchasePrice: 120,
        sellingPrice: 189,
        currentStock: 0,
        minimumStockLevel: 6,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_kb',
        name: 'TactileKey Wireless Mechanical Keyboard',
        sku: 'PER-KB-MECH',
        barcode: '890142500301',
        description: 'Hot-swappable low-profile wireless mechanical keyboard.',
        categoryId: 'seed_cat_peripherals',
        categoryName: 'Office Peripherals',
        supplierId: 'seed_sup_northstar',
        supplierName: 'NorthStar Peripherals Co.',
        purchasePrice: 68,
        sellingPrice: 119,
        currentStock: 42,
        minimumStockLevel: 12,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_mouse',
        name: 'ErgoTrack Precision Wireless Mouse',
        sku: 'PER-MS-ERGO',
        barcode: '890142500302',
        description: 'Multi-device Bluetooth and 2.4GHz ergonomic mouse.',
        categoryId: 'seed_cat_peripherals',
        categoryName: 'Office Peripherals',
        supplierId: 'seed_sup_northstar',
        supplierName: 'NorthStar Peripherals Co.',
        purchasePrice: 38,
        sellingPrice: 69,
        currentStock: 9,
        minimumStockLevel: 10,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_nvme',
        name: 'VaultSpeed 2TB NVMe Gen4 SSD',
        sku: 'STR-NVME-2TB',
        barcode: '890142500401',
        description: '7,200 MB/s read speed enterprise M.2 solid state drive.',
        categoryId: 'seed_cat_storage',
        categoryName: 'Power & Storage',
        supplierId: 'seed_sup_apex',
        supplierName: 'Apex Hardware Distribution',
        purchasePrice: 105,
        sellingPrice: 169,
        currentStock: 35,
        minimumStockLevel: 10,
        unit: 'pcs',
      },
      {
        id: 'seed_prod_ups',
        name: 'PowerGuard 1500VA Rackmount UPS',
        sku: 'PWR-UPS-1500',
        barcode: '890142500402',
        description: 'Pure sine wave battery backup with LCD telemetry panel.',
        categoryId: 'seed_cat_storage',
        categoryName: 'Power & Storage',
        supplierId: 'seed_sup_meridian',
        supplierName: 'Meridian Network Supply',
        purchasePrice: 215,
        sellingPrice: 329,
        currentStock: 11,
        minimumStockLevel: 4,
        unit: 'pcs',
      },
    ];

    const customers = [
      {
        id: 'seed_cust_vanguard',
        name: 'Vanguard Retail Group',
        email: 'purchasing@vanguardretail.example',
        phone: '+1 (312) 555-0118',
        address: '200 N Michigan Ave',
        city: 'Chicago',
        customerType: 'enterprise',
        notes: 'Net-30 enterprise hardware partner.',
      },
      {
        id: 'seed_cust_horizon',
        name: 'Horizon Logistics LLC',
        email: 'it-ops@horizonlogistics.example',
        phone: '+1 (404) 555-0194',
        address: '450 Peachtree St NE',
        city: 'Atlanta',
        customerType: 'wholesale',
        notes: 'Regional warehouse infrastructure buyer.',
      },
      {
        id: 'seed_cust_summit',
        name: 'Summit Creative Studio',
        email: 'studio@summitcreative.example',
        phone: '+1 (212) 555-0155',
        address: '75 Varick St',
        city: 'New York',
        customerType: 'wholesale',
        notes: 'Orders monitors and Thunderbolt docks quarterly.',
      },
      {
        id: 'seed_cust_elena',
        name: 'Elena Rostova',
        email: 'elena.rostova@example.com',
        phone: '+1 (650) 555-0177',
        address: '142 Oakwood Dr',
        city: 'Palo Alto',
        customerType: 'retail',
        notes: 'Direct retail workstation customer.',
      },
    ];

    const po1Items: OrderLineItem[] = [
      {
        productId: 'seed_prod_mon27',
        productName: 'ProView 27" 4K IPS Monitor',
        sku: 'MON-PV27-4K',
        quantity: 20,
        unitPrice: 310,
        lineTotal: 6200,
      },
      {
        productId: 'seed_prod_nvme',
        productName: 'VaultSpeed 2TB NVMe Gen4 SSD',
        sku: 'STR-NVME-2TB',
        quantity: 25,
        unitPrice: 105,
        lineTotal: 2625,
      },
    ];

    const po2Items: OrderLineItem[] = [
      {
        productId: 'seed_prod_kb',
        productName: 'TactileKey Wireless Mechanical Keyboard',
        sku: 'PER-KB-MECH',
        quantity: 30,
        unitPrice: 68,
        lineTotal: 2040,
      },
      {
        productId: 'seed_prod_mouse',
        productName: 'ErgoTrack Precision Wireless Mouse',
        sku: 'PER-MS-ERGO',
        quantity: 20,
        unitPrice: 38,
        lineTotal: 760,
      },
    ];

    const po3Items: OrderLineItem[] = [
      {
        productId: 'seed_prod_ap6',
        productName: 'MeshWave Wi-Fi 6E Ceiling AP',
        sku: 'NET-AP6E-PRO',
        quantity: 18,
        unitPrice: 120,
        lineTotal: 2160,
      },
    ];

    const purchases = [
      {
        id: 'seed_po_1001',
        purchaseNumber: 'PO-2026-1001',
        supplierId: 'seed_sup_apex',
        supplierName: 'Apex Hardware Distribution',
        status: 'received',
        paymentStatus: 'paid',
        items: po1Items,
        subtotal: 8825,
        discount: 200,
        taxAmount: 0,
        totalAmount: 8625,
        paidAmount: 8625,
        stockApplied: true,
        notes: 'Q4 Core Display & NVMe restock',
      },
      {
        id: 'seed_po_1002',
        purchaseNumber: 'PO-2026-1002',
        supplierId: 'seed_sup_northstar',
        supplierName: 'NorthStar Peripherals Co.',
        status: 'received',
        paymentStatus: 'partial',
        items: po2Items,
        subtotal: 2800,
        discount: 0,
        taxAmount: 0,
        totalAmount: 2800,
        paidAmount: 1400,
        stockApplied: true,
        notes: '50% deposit settled on receipt',
      },
      {
        id: 'seed_po_1003',
        purchaseNumber: 'PO-2026-1003',
        supplierId: 'seed_sup_meridian',
        supplierName: 'Meridian Network Supply',
        status: 'pending',
        paymentStatus: 'unpaid',
        items: po3Items,
        subtotal: 2160,
        discount: 0,
        taxAmount: 0,
        totalAmount: 2160,
        paidAmount: 0,
        stockApplied: false,
        notes: 'In transit — ready to receive upon dock arrival',
      },
    ];

    const sales = [
      {
        id: 'seed_sale_2001',
        invoiceNumber: 'INV-2026-2001',
        customerId: 'seed_cust_vanguard',
        customerName: 'Vanguard Retail Group',
        status: 'completed',
        paymentMethod: 'bank_transfer',
        paymentStatus: 'paid',
        items: [
          {
            productId: 'seed_prod_mon27',
            productName: 'ProView 27" 4K IPS Monitor',
            sku: 'MON-PV27-4K',
            quantity: 10,
            unitPrice: 449,
            lineTotal: 4490,
          },
          {
            productId: 'seed_prod_dock',
            productName: 'Thunderbolt 4 Pro Dock',
            sku: 'DCK-TB4-PRO',
            quantity: 10,
            unitPrice: 229,
            lineTotal: 2290,
          },
        ] as OrderLineItem[],
        subtotal: 6780,
        discount: 280,
        taxAmount: 520,
        totalAmount: 7020,
        paidAmount: 7020,
        notes: 'Delivered to Chicago HQ',
      },
      {
        id: 'seed_sale_2002',
        invoiceNumber: 'INV-2026-2002',
        customerId: 'seed_cust_horizon',
        customerName: 'Horizon Logistics LLC',
        status: 'completed',
        paymentMethod: 'credit',
        paymentStatus: 'partial',
        items: [
          {
            productId: 'seed_prod_sw24',
            productName: 'NetCore 24-Port PoE+ Managed Switch',
            sku: 'NET-SW24-POE',
            quantity: 4,
            unitPrice: 395,
            lineTotal: 1580,
          },
          {
            productId: 'seed_prod_ups',
            productName: 'PowerGuard 1500VA Rackmount UPS',
            sku: 'PWR-UPS-1500',
            quantity: 3,
            unitPrice: 329,
            lineTotal: 987,
          },
        ] as OrderLineItem[],
        subtotal: 2567,
        discount: 0,
        taxAmount: 205.36,
        totalAmount: 2772.36,
        paidAmount: 1500,
        notes: 'Remaining balance due in 15 days',
      },
      {
        id: 'seed_sale_2003',
        invoiceNumber: 'INV-2026-2003',
        customerId: 'seed_cust_summit',
        customerName: 'Summit Creative Studio',
        status: 'completed',
        paymentMethod: 'card',
        paymentStatus: 'paid',
        items: [
          {
            productId: 'seed_prod_kb',
            productName: 'TactileKey Wireless Mechanical Keyboard',
            sku: 'PER-KB-MECH',
            quantity: 8,
            unitPrice: 119,
            lineTotal: 952,
          },
          {
            productId: 'seed_prod_nvme',
            productName: 'VaultSpeed 2TB NVMe Gen4 SSD',
            sku: 'STR-NVME-2TB',
            quantity: 6,
            unitPrice: 169,
            lineTotal: 1014,
          },
        ] as OrderLineItem[],
        subtotal: 1966,
        discount: 66,
        taxAmount: 152,
        totalAmount: 2052,
        paidAmount: 2052,
        notes: 'Creative suite workstation upgrade',
      },
      {
        id: 'seed_sale_2004',
        invoiceNumber: 'INV-2026-2004',
        customerId: 'seed_cust_elena',
        customerName: 'Elena Rostova',
        status: 'completed',
        paymentMethod: 'credit',
        paymentStatus: 'unpaid',
        items: [
          {
            productId: 'seed_prod_mouse',
            productName: 'ErgoTrack Precision Wireless Mouse',
            sku: 'PER-MS-ERGO',
            quantity: 5,
            unitPrice: 69,
            lineTotal: 345,
          },
        ] as OrderLineItem[],
        subtotal: 345,
        discount: 0,
        taxAmount: 27.6,
        totalAmount: 372.6,
        paidAmount: 0,
        notes: 'Invoice awaiting customer settlement',
      },
    ];

    const movements = [
      {
        id: 'seed_mv_1',
        productId: 'seed_prod_mon27',
        productName: 'ProView 27" 4K IPS Monitor',
        sku: 'MON-PV27-4K',
        movementType: 'purchase_received',
        quantityDelta: 20,
        previousStock: 18,
        newStock: 38,
        reference: 'PO-2026-1001',
        notes: 'Received from Apex Hardware Distribution',
      },
      {
        id: 'seed_mv_2',
        productId: 'seed_prod_mon27',
        productName: 'ProView 27" 4K IPS Monitor',
        sku: 'MON-PV27-4K',
        movementType: 'sales_deduction',
        quantityDelta: -10,
        previousStock: 38,
        newStock: 28,
        reference: 'INV-2026-2001',
        notes: 'Sold to Vanguard Retail Group',
      },
      {
        id: 'seed_mv_3',
        productId: 'seed_prod_dock',
        productName: 'Thunderbolt 4 Pro Dock',
        sku: 'DCK-TB4-PRO',
        movementType: 'sales_deduction',
        quantityDelta: -10,
        previousStock: 16,
        newStock: 6,
        reference: 'INV-2026-2001',
        notes: 'Sold to Vanguard Retail Group',
      },
      {
        id: 'seed_mv_4',
        productId: 'seed_prod_kb',
        productName: 'TactileKey Wireless Mechanical Keyboard',
        sku: 'PER-KB-MECH',
        movementType: 'purchase_received',
        quantityDelta: 30,
        previousStock: 20,
        newStock: 50,
        reference: 'PO-2026-1002',
        notes: 'Received from NorthStar Peripherals Co.',
      },
      {
        id: 'seed_mv_5',
        productId: 'seed_prod_kb',
        productName: 'TactileKey Wireless Mechanical Keyboard',
        sku: 'PER-KB-MECH',
        movementType: 'sales_deduction',
        quantityDelta: -8,
        previousStock: 50,
        newStock: 42,
        reference: 'INV-2026-2003',
        notes: 'Sold to Summit Creative Studio',
      },
      {
        id: 'seed_mv_6',
        productId: 'seed_prod_mouse',
        productName: 'ErgoTrack Precision Wireless Mouse',
        sku: 'PER-MS-ERGO',
        movementType: 'sales_deduction',
        quantityDelta: -5,
        previousStock: 14,
        newStock: 9,
        reference: 'INV-2026-2004',
        notes: 'Sold to Elena Rostova',
      },
    ];

    const notifications = [
      {
        id: 'seed_notif_1',
        type: 'out_of_stock',
        title: 'Out of stock: MeshWave Wi-Fi 6E Ceiling AP',
        message:
          'SKU NET-AP6E-PRO is at 0 units. Pending PO-2026-1003 contains 18 replenishment units.',
        targetRole: 'all',
        isRead: false,
        relatedEntityId: 'seed_prod_ap6',
      },
      {
        id: 'seed_notif_2',
        type: 'low_stock',
        title: 'Low stock alert: Thunderbolt 4 Pro Dock',
        message:
          'SKU DCK-TB4-PRO has 6 units remaining (minimum threshold: 10).',
        targetRole: 'all',
        isRead: false,
        relatedEntityId: 'seed_prod_dock',
      },
      {
        id: 'seed_notif_3',
        type: 'new_sale',
        title: 'New sale INV-2026-2001',
        message: 'Vanguard Retail Group · $7,020.00 (paid)',
        targetRole: 'all',
        isRead: false,
        relatedEntityId: 'seed_sale_2001',
      },
      {
        id: 'seed_notif_4',
        type: 'new_purchase',
        title: 'Purchase order PO-2026-1003 pending receipt',
        message: 'Meridian Network Supply · 18 units · $2,160.00',
        targetRole: 'manager',
        isRead: false,
        relatedEntityId: 'seed_po_1003',
      },
    ];

    const pendingWrites: Array<{
      col: string;
      id: string;
      payload: Record<string, unknown>;
      bucket: keyof Omit<SeedResult, 'alreadyPopulated'> | 'settings' | 'sentinel';
    }> = [
      ...categories.map((c) => ({
        col: 'categories',
        id: c.id,
        bucket: 'categories' as const,
        payload: {
          name: c.name,
          description: c.description,
          imageUrl: '',
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...suppliers.map((s) => ({
        col: 'suppliers',
        id: s.id,
        bucket: 'suppliers' as const,
        payload: {
          name: s.name,
          companyName: s.companyName,
          email: s.email,
          phone: s.phone,
          address: s.address,
          city: s.city,
          country: s.country,
          taxNumber: s.taxNumber,
          notes: s.notes,
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...products.map((p) => ({
        col: 'products',
        id: p.id,
        bucket: 'products' as const,
        payload: {
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          description: p.description,
          imageUrl: '',
          categoryId: p.categoryId,
          categoryName: p.categoryName,
          supplierId: p.supplierId,
          supplierName: p.supplierName,
          purchasePrice: p.purchasePrice,
          sellingPrice: p.sellingPrice,
          currentStock: p.currentStock,
          minimumStockLevel: p.minimumStockLevel,
          unit: p.unit,
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...customers.map((cust) => ({
        col: 'customers',
        id: cust.id,
        bucket: 'customers' as const,
        payload: {
          name: cust.name,
          email: cust.email,
          phone: cust.phone,
          address: cust.address,
          city: cust.city,
          customerType: cust.customerType,
          notes: cust.notes,
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...purchases.map((po) => ({
        col: 'purchases',
        id: po.id,
        bucket: 'purchases' as const,
        payload: {
          purchaseNumber: po.purchaseNumber,
          supplierId: po.supplierId,
          supplierName: po.supplierName,
          status: po.status,
          paymentStatus: po.paymentStatus,
          items: po.items,
          subtotal: po.subtotal,
          discount: po.discount,
          taxAmount: po.taxAmount,
          totalAmount: po.totalAmount,
          paidAmount: po.paidAmount,
          stockApplied: po.stockApplied,
          notes: po.notes,
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...sales.map((sale) => ({
        col: 'sales',
        id: sale.id,
        bucket: 'sales' as const,
        payload: {
          invoiceNumber: sale.invoiceNumber,
          customerId: sale.customerId,
          customerName: sale.customerName,
          status: sale.status,
          paymentMethod: sale.paymentMethod,
          paymentStatus: sale.paymentStatus,
          items: sale.items,
          subtotal: sale.subtotal,
          discount: sale.discount,
          taxAmount: sale.taxAmount,
          totalAmount: sale.totalAmount,
          paidAmount: sale.paidAmount,
          notes: sale.notes,
          createdBy: params.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        },
      })),
      ...movements.map((mv) => ({
        col: 'stockMovements',
        id: mv.id,
        bucket: 'movements' as const,
        payload: {
          productId: mv.productId,
          productName: mv.productName,
          sku: mv.sku,
          movementType: mv.movementType,
          quantityDelta: mv.quantityDelta,
          previousStock: mv.previousStock,
          newStock: mv.newStock,
          reference: mv.reference,
          notes: mv.notes,
          performedBy: params.uid,
          performedByName: params.performerName,
          createdAt: nowTs,
        },
      })),
      ...notifications.map((n) => ({
        col: 'notifications',
        id: n.id,
        bucket: 'notifications' as const,
        payload: {
          type: n.type,
          title: n.title,
          message: n.message,
          targetRole: n.targetRole,
          isRead: n.isRead,
          relatedEntityId: n.relatedEntityId,
          createdAt: nowTs,
        },
      })),
    ];

    if (params.userRole === 'super_admin') {
      pendingWrites.push(
        {
          col: 'employeeInvites',
          id: 'sarah_chen_nexstock_example',
          bucket: 'employees',
          payload: {
            fullName: 'Sarah Chen',
            email: 'sarah.chen@nexstock.example',
            phone: '+1 (415) 555-0131',
            employeeCode: 'NX-1002',
            department: 'Supply Chain',
            jobTitle: 'Operations Manager',
            role: 'manager',
            accountStatus: 'active',
            joiningDate: '2026-01-15',
            createdBy: params.uid,
            createdAt: nowTs,
            updatedAt: nowTs,
          },
        },
        {
          col: 'employeeInvites',
          id: 'alex_rivera_nexstock_example',
          bucket: 'employees',
          payload: {
            fullName: 'Alex Rivera',
            email: 'alex.rivera@nexstock.example',
            phone: '+1 (415) 555-0148',
            employeeCode: 'NX-1003',
            department: 'Warehouse',
            jobTitle: 'Inventory Specialist',
            role: 'staff',
            accountStatus: 'active',
            joiningDate: '2026-03-01',
            createdBy: params.uid,
            createdAt: nowTs,
            updatedAt: nowTs,
          },
        },
        {
          col: 'settings',
          id: 'business',
          bucket: 'settings',
          payload: {
            businessName: 'NexStock Enterprise',
            businessEmail: params.userEmail || 'operations@nexstock.example',
            phone: '+1 (415) 555-0100',
            address: '500 Market Street, San Francisco, CA',
            currency: 'USD',
            defaultTaxRate: 8,
            defaultPageSize: 20,
            dateFormat: 'MMM dd, yyyy',
            setupCompleted: true,
            updatedAt: nowTs,
          },
        },
        {
          col: 'demoSeedStatus',
          id: 'v1',
          bucket: 'sentinel',
          payload: {
            seededBy: params.uid,
            seededAt: nowTs,
          },
        }
      );
    }

    const existingFlags = await Promise.all(
      pendingWrites.map((item) =>
        getDoc(doc(db, item.col, item.id)).then((snap) => snap.exists())
      )
    );

    const batch = writeBatch(db);
    const counts: SeedResult = {
      categories: 0,
      suppliers: 0,
      products: 0,
      customers: 0,
      purchases: 0,
      sales: 0,
      movements: 0,
      notifications: 0,
      employees: 0,
      alreadyPopulated: true,
    };

    let queuedWrites = 0;
    pendingWrites.forEach((item, index) => {
      if (!existingFlags[index]) {
        batch.set(doc(db, item.col, item.id), item.payload);
        queuedWrites += 1;
        if (item.bucket !== 'settings' && item.bucket !== 'sentinel') {
          counts[item.bucket] += 1;
          counts.alreadyPopulated = false;
        }
      }
    });

    if (queuedWrites > 0) {
      await batch.commit();
    }

    return counts;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace-seed');
  }
}

let inFlightDemoSeed: Promise<boolean> | null = null;

export async function ensureInitialDemoDataOnce(params: {
  uid: string;
  performerName: string;
  userRole: UserRole;
  userEmail: string;
}): Promise<boolean> {
  if (params.userRole !== 'super_admin') {
    return false;
  }

  if (inFlightDemoSeed) {
    return inFlightDemoSeed;
  }

  inFlightDemoSeed = (async () => {
    try {
      const sentinelRef = doc(db, 'demoSeedStatus', 'v1');
      const sentinelSnap = await getDoc(sentinelRef);
      if (sentinelSnap.exists()) {
        return false;
      }

      const existingProducts = await getCountFromServer(
        collection(db, 'products')
      );
      if (existingProducts.data().count > 0) {
        await setDoc(sentinelRef, {
          seededBy: params.uid,
          seededAt: serverTimestamp(),
        });
        return false;
      }

      const res = await seedSampleWorkspaceData({
        ...params,
        force: true,
      });
      return !res.alreadyPopulated;
    } finally {
      inFlightDemoSeed = null;
    }
  })();

  return inFlightDemoSeed;
}
