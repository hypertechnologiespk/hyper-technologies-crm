# Hyper Technologies PK CRM

A free, open-source, full-stack **Customer Relationship Management (CRM)** web application built with **Next.js 14**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, and **SQLite** (with an easy migration path to PostgreSQL).

Designed as a **zero-authentication workspace** so teams can clone, seed, and start managing leads, customers, deals, tasks, invoices, and payments in under a minute â€” free to download, use, customize, and extend under the MIT License.

---

## Features (13 Core Modules)

- **Dashboard** â€” Live KPIs (collected revenue, weighted pipeline, conversion rate, overdue alerts), date-range filters, Recharts graphs, recent activity feed, and built-in executive summary.
- **Customers** â€” Full customer directory, categories (`Enterprise`, `Mid-Market`, `SMB`, `Government`, `Individual`), statuses (`Active`, `VIP`, `At Risk`, `Inactive`), interaction notes, CSV bulk import with email deduplication, and per-account health score.
- **Leads** â€” Lead tracking with source, priority, budget, follow-up dates, bulk actions, and **one-click Lead â†’ Customer + Deal conversion** inside an atomic Prisma transaction.
- **Sales Pipeline** â€” 7-stage Kanban (`New Opportunity` 10% â†’ `Contacted` 25% â†’ `Qualified` 45% â†’ `Proposal` 65% â†’ `Negotiation` 85% â†’ `Won` 100% â†’ `Lost` 0%) with stage-change history and probability-weighted forecasting.
- **Deals** â€” Deal management linked to customers, leads, assignees, and closing dates.
- **Tasks & Calendar** â€” Priority tasks with automatic overdue detection and unified calendar view.
- **Employees** â€” Internal team roster for ownership, attribution, and performance tracking.
- **Products & Services** â€” SKU catalog with unit prices and tax percentages.
- **Invoices & Payments** â€” Multi-item billing with proportional discount-adjusted tax calculation, partial/full payment recording (`Bank Transfer`, `Cash`, `Cheque`, `Online`, `Card`), automatic status updates (`UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `CANCELLED`), and branded **A4 PDF** export (`jsPDF`).
- **Reports & Offline AI Summary** â€” Deterministic local analytics engine (no API keys required) that computes a `0â€“100` CRM Health Score, highlights, risks, prioritized actions, Q&A answers, and multi-page PDF reports.
- **Notifications & Activity Trail** â€” In-app alerts and relational audit logs.
- **Settings & 3 Switchable Themes** â€” Company profile, multi-currency support (`PKR`, `USD`, `AED`, `GBP`, `EUR`), timezone, and 3 themes (`Corporate Light`, `Midnight Dark`, `Dark Emerald`) with synchronized chart palettes.

---

## Tech Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Radix UI, Lucide Icons, Recharts
- **Backend:** 29 Next.js API Route Handlers, Zod validation, Prisma ORM (16 normalized relational models)
- **Database:** SQLite (`WAL` mode) by default â€” switch `provider` to `postgresql` in `prisma/schema.prisma` for Supabase / Neon / PostgreSQL deployment
- **Export & Import:** `jsPDF` + `jspdf-autotable` (A4 PDF invoices & reports), custom RFC-compliant CSV parser/serializer
- **Testing:** Vitest (`src/test/crm.test.ts`)

---

## Quick Start

### Prerequisites
- **Node.js 18+** and **npm**

### 1. Clone & install
```bash
git clone https://github.com/hypertechnologiespk/hyper-technologies-crm.git
cd hyper-technologies-crm
npm install
```

### 2. Configure environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(On Windows PowerShell: `Copy-Item .env.example .env`)*

### 3. Initialize & seed the SQLite database
```bash
npm run db:generate
npm run db:push
npm run db:seed
```

### 4. Start the development server
```bash
npm run dev
```
Open **http://localhost:3000** in your browser.

---

## Useful Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run typecheck` | Run TypeScript compiler check |
| `npm test` | Run Vitest unit & database integrity tests |
| `npm run db:reset` | Reset database and re-seed sample data |

---

## License

Released under the [MIT License](./LICENSE). Free to use, modify, and distribute.

*Developed by hypertechnologiespk*
