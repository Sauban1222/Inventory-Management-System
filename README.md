# NexStock — Inventory & Business Management System

NexStock is a full-stack Inventory and Business Management platform designed for real-world retail, wholesale, and multi-department operations. It centralizes catalog control, atomic stock adjustments, supplier procurement, customer sales, PDF invoicing, financial analytics, team RBAC, and operational notifications in one workspace.

---

## Key Capabilities

- **Authentication & Role-Based Access Control (RBAC)**
  - Google Sign-In and Email/Password authentication backed by Firebase Auth.
  - Three hierarchical roles (`super_admin`, `manager`, `staff`) enforced across both UI routes, Firestore Security Rules, and Express API middleware.
  - Password reset workflows, persistent session handling, and first-time workspace onboarding (`SetupWorkspacePage`).
  - Employee invitation adoption (`employeeInvites`) so invited team members automatically inherit their assigned role, department, and status upon first login.
- **Inventory, Catalog & Stock Ledger**
  - **Products & Categories**: SKU/barcode indexing, cost vs. selling price margin tracking, minimum stock thresholds, and validated product/category image uploads (`/api/v1/uploads/image`).
  - **Inventory & Stock Movements**: Atomic Firestore transactions (`runTransaction`) guaranteeing consistent stock deltas and an immutable audit trail (`purchase_received`, `sales_deduction`, `manual_addition`, `manual_reduction`, `return`, `adjustment`) alongside automatic low-stock / out-of-stock alerts.
- **Procurement, Sales & Invoicing**
  - **Suppliers & Purchases**: Purchase Order creation (`draft`, `pending`, `received`, `cancelled`) with automatic stock replenishment and movement logging when marked received.
  - **Customers & Sales**: Order entry with line items, discounts, tax rate calculations, payment methods (`cash`, `card`, `bank_transfer`, `credit`), real-time stock validation, and automatic stock deduction.
  - **Invoices**: Filterable invoice registry, partial/full payment settlement recording, printable browser view, and branded **PDF Invoice generation** (`jsPDF` + `jspdf-autotable`).
- **Analytics, Reporting & Administration**
  - **Executive Dashboard**: Revenue, purchase spend, profit margin, inventory valuation, low-stock counters, and interactive Recharts visualizations with date-range filtering.
  - **Business Reports**: Sales Summary, Inventory Valuation, Low Stock, and Top Selling Products reports with one-click **PDF** and **Excel (`.xlsx`)** export (`ExcelJS`).
  - **Employees, Notifications & Settings**: Employee directory & role/status management, unread operational alerts, and Profile, Business, Security, and Dark/Light Appearance settings.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide React, Sonner |
| **Document Exports** | `jsPDF`, `jspdf-autotable`, `ExcelJS`, `date-fns` |
| **Backend API** | Node.js, Express 4, TypeScript (`tsx`), Zod, Helmet, CORS, `express-rate-limit` |
| **Database & Auth** | Firebase Authentication, Cloud Firestore (with `firestore.rules` + `firebase-blueprint.json`), PostgreSQL reference schema (`database/schema.sql`) |

---

## Project Structure

```text
├── backend/
│   └── src/
│       ├── config/          # Environment validation & Firebase token verifier
│       ├── controllers/     # Health, session, server totals & secure image upload
│       ├── middleware/      # Bearer token verification, RBAC guards, error handler
│       ├── routes/          # /api/v1 REST endpoints
│       ├── services/        # Financial calculations & caller-scoped auth resolution
│       ├── types/           # Backend TypeScript contracts
│       ├── utils/           # Standardized API JSON envelopes
│       └── validators/      # Zod payload schemas
├── database/
│   └── schema.sql           # Normalized 18-table PostgreSQL reference DDL
├── docs/
│   └── architecture.md      # System architecture & RBAC boundary specification
├── src/
│   ├── components/          # Brand logo, UI primitives, Sidebar, TopNav, AppShell
│   ├── contexts/            # AuthContext & ThemeContext
│   ├── lib/                 # Firebase client initialization & Axios API client
│   ├── pages/               # 16 route pages covering every business module
│   ├── services/            # Modular Firestore services & atomic transactions
│   ├── types/               # Domain models & RBAC permission matrix
│   └── utils/               # Currency/date formatters, PDF & Excel exporters
├── tests/                   # Node test runner unit & API security tests
├── firebase-blueprint.json  # Firestore schema blueprint
├── firestore.rules          # Hardened Firestore Security Rules
└── server.ts                # Unified Express + Vite dev/production server (port 3000)
```

---

## Environment Variables

Copy `.env.example` to `.env` when running outside AI Studio and configure:

```bash
PORT=3000
NODE_ENV=development
APP_URL="http://localhost:3000"
CORS_ALLOWED_ORIGINS="http://localhost:3000"
```

Firebase client configuration is loaded from `/firebase-applet-config.json`. Never commit `.env` files, service account keys, or client secrets.

---

## Installation & Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Start the full-stack server (Express API + Vite frontend on port 3000)**:
   ```bash
   npm run dev
   ```
3. **Build for production**:
   ```bash
   npm run build
   npm start
   ```

---

## Verification & Testing

- **Type-check (`tsc --noEmit`)**:
  ```bash
  npm run lint
  ```
- **Validate Firestore Security Rules**:
  ```bash
  npm run lint:rules
  ```
- **Run automated unit & API security tests**:
  ```bash
  npm test
  ```

---

## Security Architecture

- **Zero Secrets in Client**: All server secrets remain in environment variables; Firebase Web API config uses domain-restricted public identifiers alongside strict Firestore Security Rules.
- **Server-Verified Auth & RBAC**: Protected Express routes validate Firebase ID tokens (`verifyIdToken`), verify active account status, and enforce role authorization before executing requests.
- **Upload Hardening**: Image uploads restrict extensions and magic bytes to PNG, JPEG, and WebP under 2 MB with strict path confinement inside `uploads/`.
- **Database Integrity**: Multi-document stock deductions and purchase receipts run inside Firestore transactions (`runTransaction`), preventing negative inventory drift or unlogged stock changes.
- **Reference SQL Schema**: Teams deploying to standalone PostgreSQL/Supabase can provision the normalized relational schema directly from `database/schema.sql`.
