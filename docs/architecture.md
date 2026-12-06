# NexStock Architecture Overview

## 1. Runtime Topology
- **Unified Entrypoint (`server.ts`)**: Express server running on port `3000`, serving `/api/v1/*` REST routes and mounting Vite middleware in development (or `dist/` static assets in production).
- **Frontend (`src/`)**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router v7, TanStack Query, React Hook Form + Zod, Lucide Icons, Recharts, Sonner.
- **Backend (`backend/src/`)**: Express, Helmet, CORS allowlist, express-rate-limit, Zod validation, Firebase Admin Auth (`verifyIdToken`), and standardized JSON envelopes (`apiResponse.ts`).
- **Database & Auth**: Firebase Authentication (Google Sign-In + Email/Password support) and Firebase Enterprise Firestore (`firestore.rules` + `firebase-blueprint.json`), accompanied by a 18-table normalized PostgreSQL reference schema (`database/schema.sql`) for external SQL deployments.

## 2. Security & RBAC Model
- **Three Roles**: `super_admin`, `manager`, `staff`.
- **Dual Enforcement**:
  1. Frontend UI & route guards (`ProtectedRoute`, `PERMISSION_MATRIX`).
  2. Backend JWT verification (`requireAuth`, `requireRole`) & Firestore Security Rules (`firestore.rules`) enforcing schema validation, `request.time` integrity, PII isolation, and non-negative stock invariants.
