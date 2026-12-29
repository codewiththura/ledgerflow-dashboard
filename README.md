# LedgerFlow

A modern, real-time financial ledger and performance analytics **Progressive Web App (PWA)** built with **Next.js 16 (App Router)**, **TypeScript**, and **Firebase (Auth & Firestore)**. Designed to track product and installment-based service sales, custom income, operational/personal expenses, and multi-account cash flow with strict role-based visibility isolation.

> [!IMPORTANT]
> **AI-Assisted Development & Security / Personal Data Notice**
>
> This application was **written by AI and guided by a human** (architecture direction, business rules, workflow design, and review). It is currently optimized for **personal / private / small-team use**.
>
> Because it handles **personal and financial data**, **do not deploy it for sensitive or multi-tenant production workloads without a thorough human audit and end-to-end testing**. Specifically verify:
> 1. **Firestore Security Rules**: Publish and test [firestore.rules](firestore.rules) in Firebase Console / Emulator Suite to ensure server-side enforcement of role isolation (`admin` vs `moderator`) and `shared == true` visibility scoping.
> 2. **Authentication & Account Security**: Verify session handling, account approval workflows, and admin privilege assignment. Never commit `.env.local` or exported JSON backups.
> 3. **API Key & Domain Restrictions**: Restrict your Firebase Web API key to authorized domains in Google Cloud Console and enable App Check if exposing the app publicly.
> 4. **Data Privacy & Backups**: Keep regular offline backups (using the read-only export tool below) and review what customer fields (e.g., emails, social names) are stored.
> 5. **Client-Side Balance Transactions**: For maximum security in public multi-user production environments, consider moving balance mutations from client-side Firestore `runTransaction` calls into server-side Cloud Functions / Admin SDK endpoints so `accounts` writes can be locked exclusively to admins/backend code.

---

## Table of Contents

- [Key Features](#key-features)
- [Roles & Permissions Matrix](#roles--permissions-matrix)
- [User Guide & Business Flows](#user-guide--business-flows)
  - [1. Sign Up & Approval](#1-sign-up--approval)
  - [2. Dashboard & Analytics](#2-dashboard--analytics)
  - [3. Recording Sales (Products & Services)](#3-recording-sales-products--services)
  - [4. Custom Income & Expenses](#4-custom-income--expenses)
  - [5. Searching, Date Filtering & Sorting](#5-searching-date-filtering--sorting)
  - [6. Managing Products & Catalogs](#6-managing-products--catalogs)
  - [7. Accounts, Transfers & Close / Reopen Flow (Admin)](#7-accounts-transfers--close--reopen-flow-admin)
  - [8. Users Management (Admin)](#8-users-management-admin)
  - [9. Settings & Installing as a PWA](#9-settings--installing-as-a-pwa)
- [Developer Guide](#developer-guide)
  - [Tech Stack](#tech-stack)
  - [Architecture & Project Structure](#architecture--project-structure)
  - [Firestore Data Model & Atomic Transactions](#firestore-data-model--atomic-transactions)
  - [Pagination, Search & Zero-Index Sorting](#pagination-search--zero-index-sorting)
  - [PWA & Performance Architecture](#pwa--performance-architecture)
  - [Configuration & Local Development](#configuration--local-development)
  - [Firestore Security Rules Deployment](#firestore-security-rules-deployment)
  - [Production Build & Deployment](#production-build--deployment)
  - [Testing, Linting & Verification](#testing-linting--verification)
- [Database Export Utility (Strictly Read-Only)](#database-export-utility-strictly-read-only)

---

## Key Features

- **Role-Aware Dashboard**:
  - **Standard User (`moderator`)**: Focused `Shared` business view with KPIs (**Total Inflow**, **Total Expenses**, **Net Profit**, **Profit Margin**), quick metrics (**Pending Receivables**, **Collection Rate**, **Active Customers**, **Total Discounts**), **Daily / Monthly** inflow vs expense trend chart, separated **Products** and installment-based **Services** revenue breakdown, **Sales by Channel**, **Expense Breakdown**, **Pending Installments** (oldest first), and **Recent Activity**.
  - **Admin (`admin`)**: Full **Shared vs Private (`Only Me`) vs Total** visibility summary table, in-period manual adjustments summary, tabbed visibility trend chart, **Available Balance** with active/closed (frozen) account disclosures, plus all operational cards.
- **Products & Installment-Based Services**: Supports itemized product sales and service sales with **Full** or **Partial** installment plans, tracking each installment's status (`Paid` / `Pending`), deposit account, and `paidDate`.
- **Custom Income & Expense Tracking**: Dedicated `/income` and `/expenses` pages with category types (`Business` / `Personal` for expenses), account assignment, optional notes, and visibility flags.
- **Full-Record Search, Date Filter & Column Sorting**: Instant hybrid search, preset/custom date filtering, and full-record sorting by **Date** and **Amount / Total** (`asc → desc → clear`) across Sales and Expenses without requiring extra Firestore composite indexes.
- **Multi-Account Management & Archiving**: Real-time balances, manual `Cash In` / `Cash Out` adjustments, inter-account transfers with optional fixed or percentage fees, and a safe **Close / Reopen Account** workflow (transfer balance & close, or freeze balance & close).
- **Atomic Firestore Transactions**: Every balance-affecting write (create/edit/delete sale, installment payment, income, expense, adjustment, transfer, account close/reopen) runs inside Firestore `runTransaction` to prevent balance drift.
- **Consistent Settings & Dark Mode**: Light / Dark / System theme, global date format selector, and admin-configured global **Default Account** pre-selected across all modals (account balances are hidden inside dropdowns).
- **Error & Loading Resilience**: Unified `DataErrorState` banners/cards with Retry, 15s Firestore read timeouts (`withTimeout`), `AuthGuard` error recovery (no infinite loading spinners), and per-action busy/disabled states to prevent double submits.
- **Fast Installable PWA**: Optimized 192×192 / 512×512 icons, Cache-First strategy for immutable `/_next/static/*` assets, Network-First HTML shell with offline fallback, RSC payload bypass, idle-deferred service worker registration, and direct `/dashboard` start URL.

---

## Roles & Permissions Matrix

All client-side permissions are centralized in [`lib/permissions.ts`](lib/permissions.ts) and mirrored server-side in [`firestore.rules`](firestore.rules).

| Capability | Unapproved / Pending | Standard User (`moderator`) | Admin (`admin`) |
| --- | :---: | :---: | :---: |
| Access app pages | `/pending` only | Yes | Yes |
| View/manage **Shared** Sales, Income, Expenses | No | Yes | Yes |
| View/manage **Private (`Only Me`)** records | No | **No** (strictly isolated) | Yes |
| Toggle record visibility (`Shared` ↔ `Only Me`) | No | **No** | Yes |
| Visible accounts in dropdowns | No | Active Default Account only (e.g., `Moe's Account`) | All active accounts |
| Create / Edit Products | No | Yes | Yes |
| Delete Products | No | **No** | Yes |
| Manage Categories, Services & Discounts | No | Yes | Yes |
| View & manage `/accounts` (adjust, transfer, close/reopen) | No | **No** | Yes |
| View & manage `/users` (approve, role, delete profile) | No | **No** | Yes |
| Change Theme & Date Format (`/settings`) | No | Yes (per device) | Yes (per device) |
| Change global Default Account (`/settings`) | No | **No** | Yes |

> **Important Security Note**: Standard users are blocked from reading or modifying `accounts/{id}` fields other than `currentBalance` on **active (non-closed)** accounts inside transactions. Closed accounts reject all new money-in/out mutations both in `lib/accounts-db.ts` and in `firestore.rules`.

---

## User Guide & Business Flows

### 1. Sign Up & Approval
1. Open the app and navigate to **Sign Up** (`/signup`) to create an account with email and password.
2. Newly registered accounts start as **Pending** (`role: "moderator"`, `approved: false`) and are routed to `/pending`.
3. An **Admin** must approve the account from `/users` before access is granted. Click **Refresh Status** on `/pending` if needed (updates also apply live via Firestore `onSnapshot`).
4. Once approved, you are redirected straight to `/dashboard`.

### 2. Dashboard & Analytics
- Use the **period selector** (`1W`, `1M`, `3M`, `1Y`, `18M`, `2Y`, `3Y`, or `Custom` start/end dates) at the top to filter all KPIs, charts, and tables.
- Toggle the **Revenue Trend** chart between **Daily** and **Monthly** views. Paid service installments are bucketed by their actual `paidDate`, so cross-month collections show accurately.
- **Pending Installments** are listed **oldest date first** so overdue customer balances stand out immediately.
- **Admin View** displays side-by-side **Shared / Only Me / Total** metrics, manual account adjustments within the selected period, and active vs closed/frozen account balance disclosure under **Available Balance**.

### 3. Recording Sales (Products & Services)
1. Go to **Sales** (`/sales`) and click **New Sale**.
2. Choose **Product Sale** or **Service Sale**:
   - **Product Sale**: Select one or more products from the catalog (quantities merge automatically), apply an optional preset or custom discount, pick the active deposit account (pre-selected to the global default), and save.
   - **Service Sale**: Pick a service template or enter a name/type/price, then choose **Full** or **Partial** payment:
     - **Full**: Creates one `Paid` installment tied to the selected account on the sale date.
     - **Partial**: Configure installment rows (count, amounts, statuses, accounts, paid dates).
3. To collect a pending installment later, click the **Eye** icon on a sale row to open **Sale Details**, click **Mark paid** on the pending installment, choose the deposit account and paid date, and confirm. The account balance updates atomically.
4. Use **Discounts** and **Services** buttons in the Sales toolbar to manage reusable templates.

### 4. Custom Income & Expenses
- **Income (`/income`)**: Log non-sale cash inflows (consulting, freelance, capital, refunds, etc.) with title, amount, type, deposit account, date, note, and (for admins) visibility.
- **Expenses (`/expenses`)**: Log operational **Business** or **Personal** expenses. Editing an expense's amount or account automatically adjusts both the old and new account balances in a single atomic transaction.
- Deleting any Sale, Income, or Expense reverts its balance effect atomically.

### 5. Searching, Date Filtering & Sorting
Available across ledger tables (**Sales**, **Expenses**, **Income**, **Products**):
- **Instant Search**: Typing fetches all accessible records once (respecting your role and active date filter), caches them in memory, and filters across multiple tokens (customer, email, channel, item/service, title, note, account, date, etc.).
- **Date Filter**: Narrow records using presets (`Today`, `Last 7 Days`, `Last 30 Days`, `This Month`, `Last Month`, `This Year`) or a **Custom** start/end range.
- **Sort by Column** (**Sales** & **Expenses**): Click the **Date** or **Total / Amount** column header to cycle across **all matching records**:
  1. First click → **Ascending** (`Old → New` or `Low → High`)
  2. Second click → **Descending** (`New → Old` or `High → Low`)
  3. Third click → **Clear** (returns to default: newest date first)
  - When a sort is active, an indicator chip appears in the toolbar with a one-click **× Clear** button.
  - Sorting reuses the in-memory cache so switching directions is instant with zero extra database reads.

### 6. Managing Products & Catalogs
- Go to **Products** (`/products`) to add, edit, search, and (admins only) delete products.
- Use the **Categories** button in the toolbar to create or delete product categories. At least one category is required before creating a product.

### 7. Accounts, Transfers & Close / Reopen Flow (Admin)
Go to **Accounts** (`/accounts`):
- **New Account**: Create a payment/cash account with an initial balance.
- **Adjust Balance**: Record a manual `Cash In` or `Cash Out` adjustment with a required reason.
- **Transfer Funds**: Move funds between two **active** accounts with optional **Fixed** or **Percentage** transfer fees. Logs two linked adjustment entries (`isTransfer: true`); deleting either entry reverts both sides atomically.
- **Edit Account**: Rename an account (automatically propagates the new name across sales, incomes, expenses, and adjustments) or edit its initial balance (adjusts current balance by the delta and logs an `initial_balance` entry).
- **Close Account (Archive)**:
  - **Default Account guard**: Cannot close the global Default Account until another active default is chosen in `/settings`.
  - **Negative balance (`< 0`)**: Blocked until adjusted/settled to `Ks 0` or above.
  - **Zero balance (`=== 0`)**: Closes immediately with an optional reason.
  - **Positive balance (`> 0`)**: Choose between:
    - **Transfer balance & close (Recommended)**: Atomically transfers `currentBalance - fee` to an active destination account, brings the closing account to `Ks 0`, writes linked transfer logs, and marks it `closed`.
    - **Keep balance frozen & close**: Preserves the balance in total liquidity while blocking all new inflows/outflows.
  - Closed accounts are automatically hidden from all new transaction and default-account dropdowns and rejected inside Firestore transactions.
- **Reopen Account**: Click the reopen action on any closed account row to restore `status: "active"` and clear close metadata.

### 8. Users Management (Admin)
Go to **Users** (`/users`) to:
- **Approve / Revoke** user access.
- Toggle role (**Make Admin** / **Make Mod**).
- **Delete** a user's Firestore profile document (cannot delete or revoke your own account; note this removes only the database profile, not Firebase Auth login credentials).

### 9. Settings & Installing as a PWA
Go to **Settings** (`/settings`):
- **Appearance**: Choose **Light**, **Dark**, or **System** theme (saved per device in `localStorage` with zero-flash pre-paint initialization).
- **Date Format**: Pick a consistent date display format applied across tables, details, and activity feeds (saved per device).
- **Default Account (Admin)**: Select the active account pre-selected in all Sale, Income, Expense, and Adjustment dialogs. Standard users see only this account.
- **Install as App**:
  - **Android / Desktop Chrome / Edge**: Click the browser's **Install App** icon in the address bar or menu.
  - **iOS Safari**: Tap **Share** → **Add to Home Screen**.

---

## Developer Guide

### Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org/) (App Router, Turbopack) |
| Language | [TypeScript 5](https://www.typescriptlang.org/) |
| UI & Styling | [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Radix UI](https://www.radix-ui.com/), [shadcn/ui](https://ui.shadcn.com/) |
| Charts & Icons | [Recharts 3](https://recharts.org/), [Lucide React](https://lucide.dev/) |
| Backend / Auth | [Firebase 12](https://firebase.google.com/) (Firebase Auth & Cloud Firestore) |
| Testing | Node.js built-in test runner (`node --test --experimental-strip-types`) |

### Architecture & Project Structure

```text
ledgerflow/
├── app/                         # Next.js App Router pages
│   ├── dashboard/page.tsx       # Role-aware analytics dashboard
│   ├── sales/page.tsx           # Sales ledger, search, date filter & sorting
│   ├── income/page.tsx          # Custom income ledger
│   ├── expenses/page.tsx        # Expenses ledger, search, date filter & sorting
│   ├── products/page.tsx        # Product & category catalog
│   ├── accounts/page.tsx        # Admin: accounts, transfers & close/reopen
│   ├── users/page.tsx           # Admin: user approvals & roles
│   ├── settings/page.tsx        # Theme, date format & default account
│   ├── login/page.tsx           # Authentication login
│   ├── signup/page.tsx          # Registration (starts unapproved)
│   ├── pending/page.tsx         # Holding screen awaiting admin approval
│   ├── manifest.ts              # PWA Web App Manifest (start_url: /dashboard)
│   └── layout.tsx               # Providers, viewport, preconnect & theme script
├── components/
│   ├── accounts/                # CloseAccountDialog
│   ├── dashboard/               # KPI strip, charts, installments, activity cards
│   ├── sales/                   # SaleFormDialog, SaleDetailsDialog, catalog dialogs
│   ├── ui/                      # shadcn/ui primitives
│   ├── auth-guard.tsx           # Route protection & profile error recovery UI
│   ├── confirm-dialog.tsx       # Reusable destructive action confirmation
│   ├── data-error-state.tsx     # Unified inline/banner retryable error UI
│   ├── date-filter-bar.tsx      # Preset + custom date filter controls
│   ├── nav-layout.tsx           # Responsive sidebar, mobile drawer, offline badge
│   ├── pagination-controls.tsx  # Shared page/page-size controls
│   ├── search-input.tsx         # Debounced search input with clear button
│   └── sortable-table-head.tsx  # Accessible asc/desc/clear column header
├── context/
│   ├── auth-context.tsx         # Firebase Auth, live profile sync, SW registration
│   └── settings-context.tsx     # Theme, date format & global default account
├── hooks/
│   ├── use-firestore-pagination.ts  # Cursor pagination + timeout + stale guards
│   └── use-firestore-search.ts      # On-demand cached full-record search & sort
├── lib/
│   ├── accounts-db.ts           # Strictly typed atomic Firestore transactions
│   ├── account-access.ts        # Active/closed & role-based account filtering
│   ├── dashboard-utils.ts       # Pure dashboard aggregation utilities
│   ├── date-filter-utils.ts     # Pure date-range preset resolution
│   ├── date-format.ts           # Consistent date/timestamp formatting
│   ├── expense-utils.ts         # Expense validation & permission wrappers
│   ├── firebase.ts              # Firebase app/auth/Firestore initialization
│   ├── firestore-error.ts       # Read/action error normalization
│   ├── firestore-timeout.ts     # Timer-safe promise timeout wrapper
│   ├── income-utils.ts          # Income validation & permission wrappers
│   ├── permissions.ts           # Single source of truth for RBAC & routes
│   ├── search-utils.ts          # Multi-token matchers & client pagination
│   └── sort-utils.ts            # Pure Date/Amount sort cycling & comparators
├── public/
│   ├── sw.js                    # Service worker (v3: static/runtime split)
│   ├── icon-192x192.png         # Optimized 192×192 PWA icon
│   └── icon-512x512.png         # Optimized 512×512 PWA icon
├── scripts/export/              # Isolated strictly read-only backup CLI
├── tests/                       # Isolated unit tests (zero DB/network calls)
├── firestore.rules              # Production Firestore Security Rules
└── next.config.ts               # Bundle optimization, compression & PWA headers
```

> **Note**: If present in your local checkout, `app/account-vault-desktop/` is a separate standalone directory and is not part of the LedgerFlow web application.

### Firestore Data Model & Atomic Transactions

| Collection | Purpose | Access |
| --- | --- | --- |
| `users` | Profiles (`uid`, `email`, `role`, `approved`, `createdAt`) | Self read / Admin full |
| `sales` | Product & installment-based service sales (`shared` flag) | Admin full / Mod `shared == true` |
| `incomes` | Custom income entries (`shared` flag) | Admin full / Mod `shared == true` |
| `expenses` | Business & personal expenses (`shared` flag) | Admin full / Mod `shared == true` |
| `products` | Product catalog | Approved read/create/update / Admin delete |
| `categories` | Product categories | Approved read/write |
| `services` | Service templates | Approved read/write |
| `discounts` | Reusable preset discounts | Approved read/write |
| `accounts` | Payment accounts (`initialBalance`, `currentBalance`, `status`) | Admin full / Mod read + `currentBalance` on active accounts |
| `account_adjustments` | Manual adjustments, `initial_balance` logs, linked transfers | Admin only |
| `settings` | Global app config (`settings/app`: `defaultAccountId`, `defaultAccountName`) | Approved read / Admin write |

All balance mutations live in [`lib/accounts-db.ts`](lib/accounts-db.ts) and execute inside `runTransaction()` with `assertAccountActive()` checks so closed accounts cannot receive or send new funds.

### Pagination, Search & Zero-Index Sorting

- **Default state** (no search query, no custom sort): Uses `useFirestorePagination` with Firestore cursor pagination (`limit(pageSize + 1)`) and the existing `(shared ASC, date DESC)` composite index. `hasMore` falls back cleanly to fetch-lookahead if `getCountFromServer` times out.
- **Active search or custom sort**: `useFirestoreSearch` (`forceClientMode: true`) executes the **exact same** scoped query once without `limit()`, caches the documents in memory, applies multi-token search and/or Date/Amount sorting, and paginates client-side. This guarantees **zero new Firestore composite indexes** and instant `0ms` re-sorting when toggling `asc → desc → clear`.

### PWA & Performance Architecture

- **Service Worker** ([`public/sw.js`](public/sw.js)):
  - `ledgerflow-static-v3`: **Cache-First** for immutable hashed `/_next/static/*` assets (zero redundant network fetches on launch/reload) and precached icons.
  - `ledgerflow-runtime-v3`: **Network-First** for HTML navigations with `/dashboard` and `/login` offline fallback, **Stale-While-Revalidate** for public images/SVGs/fonts, capped at 60 entries.
  - Explicitly bypasses `/sw.js`, `/manifest.webmanifest`, `/api/*`, and Next.js App Router **RSC payload requests** (`RSC: 1`, `Next-Router-Prefetch: 1`, `?_rsc`) to prevent stale router transitions after deployments.
- **Idle Registration** ([`context/auth-context.tsx`](context/auth-context.tsx)): Only registers in production with `{ scope: "/", updateViaCache: "none" }`, deferred via `requestIdleCallback` so cold-launch Auth and Firestore calls run first, and avoids reloading on first-time installs.
- **Icons & Headers**: Icons resized to exact `192×192` (~16 KB) and `512×512` (~143 KB); `next.config.ts` enables `optimizePackageImports` (`lucide-react`, `recharts`, `radix-ui`), `compress: true`, `no-cache` headers for `/sw.js`, immutable caching for icons, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

### Configuration & Local Development

#### 1. Prerequisites
- **Node.js** 20+ (22+ recommended for `--experimental-strip-types` test runs)
- **npm** 10+
- A **Firebase** project with **Email/Password Authentication** and **Cloud Firestore** enabled

#### 2. Environment Variables
Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in your Firebase project values:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

#### 3. Install & Run

```bash
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) (redirects to `/dashboard`, or `/login` if signed out).

> Note: Service worker registration is intentionally disabled in `next dev` so Turbopack hot-reload stays fast. Test full PWA behavior using `npm run build && npm run start` (or over HTTPS in production).

### Firestore Security Rules Deployment

#### Option A: Firebase Console (No CLI)
1. Open [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Go to **Build → Firestore Database → Rules**.
3. Replace the contents with [`firestore.rules`](firestore.rules).
4. Click **Publish**.

#### Option B: Firebase CLI
```bash
firebase deploy --only firestore:rules
```

#### Bootstrapping the First Admin Account
Because [`firestore.rules`](firestore.rules) strictly prevents clients from self-assigning `role: "admin"` or `approved: true`:
1. Register your first user via `/signup` (creates an unapproved `moderator` profile in `users/{uid}`).
2. In **Firebase Console → Firestore Database → Data → `users`**, open that user's document and manually set:
   - `role`: `"admin"`
   - `approved`: `true`
3. Refresh the app — you now have full Admin access and can approve other users from `/users`.

### Production Build & Deployment

#### Local Production Check
```bash
npm run build
npm run start
```

#### Deploying to Vercel (Recommended)
1. Push the repository to GitHub/GitLab/Bitbucket (verify `.env.local` and `exports/` are git-ignored).
2. Import the repo into [Vercel](https://vercel.com/).
3. Add all `NEXT_PUBLIC_FIREBASE_*` environment variables in **Project Settings → Environment Variables**.
4. Deploy — Vercel automatically serves over HTTPS (required for PWA installation and Service Workers).
5. In **Firebase Console → Authentication → Settings → Authorized domains**, add your deployed domain.
6. In **Google Cloud Console → APIs & Services → Credentials**, restrict your Firebase Web API key HTTP referrers to your production domain(s).

### Testing, Linting & Verification

All unit tests run completely isolated with **zero database or network calls** (currently **81 tests across 16 suites** covering permissions/RBAC, account access & archiving, dashboard aggregations, date filters & formatting, search matchers, sort utilities, error formatting, expense/income validation, and export serialization):

```bash
# Run all unit tests
npm test

# Run export-specific tests only
npm run test:export

# Check service worker syntax
node --check public/sw.js

# Run ESLint on the LedgerFlow web app
npx eslint app components context hooks lib --ignore-pattern 'app/account-vault-desktop/**'

# Typecheck
npx tsc --noEmit

# Production build
npm run build
```

---

## Database Export Utility (Strictly Read-Only)

LedgerFlow includes an isolated, **strictly read-only** CLI script to export Firestore collections into portable JSON backups.

### Safety Guarantees
- **Read-Only**: Uses only `getDocs(collection(db, ...))` — zero mutation APIs (`addDoc`, `setDoc`, `updateDoc`, `deleteDoc`, `writeBatch`, `runTransaction`).
- **Lossless Serialization**: Preserves document IDs and converts Firestore `Timestamp` and JS `Date` values to ISO 8601 strings.
- **Git-Ignored**: Writes to `exports/` (listed in `.gitignore`) so private financial records are never accidentally committed.

### Usage

```bash
# Export all collections with credentials
npm run export:data -- --email=your-email@example.com --password=your-password

# Or store EXPORT_AUTH_EMAIL & EXPORT_AUTH_PASSWORD in .env.local and run:
npm run export:data

# Export specific collections
npm run export:data -- --collections=sales,expenses
npm run export:data -- --collection=accounts

# Custom output directory / compact single-line JSON / help
npm run export:data -- --outDir=./exports/my-backup
npm run export:data -- --compact
npm run export:data -- --help
```

### Output Structure

```text
exports/
└── export-YYYY-MM-DD_HH-MM-SS/
    ├── manifest.json            # Counts, timestamps, project ID & file sizes
    ├── all-data.json            # Unified { [collection]: [...] } export
    ├── accounts.json
    ├── account_adjustments.json
    ├── sales.json
    ├── incomes.json
    ├── expenses.json
    ├── products.json
    ├── categories.json
    ├── services.json
    ├── discounts.json
    └── users.json
```
