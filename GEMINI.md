# GEMINI.md — Gadai Emas (Gold Pawn Shop MVP)

## Project Overview
Back-office web application for an Indonesian **Gadai Emas** (gold pawn shop) built as a TypeScript monorepo, deployable to **AWS** (ECS Fargate + RDS PostgreSQL + S3).

### Monorepo Structure
- `apps/api` — Node.js + Express + TypeScript + Prisma ORM + PostgreSQL + PDFKit + AWS SDK v3 (`@aws-sdk/client-s3`)
- `apps/web` — Next.js 15 (App Router) + React + TypeScript + Tailwind CSS v4 (Bahasa Indonesia UI)
- `infra` — AWS CDK (TypeScript) provisioning VPC, private RDS PostgreSQL 16, encrypted S3 bucket, Secrets Manager, and ALB ECS Fargate services

---

## Domain & Business Rules (Indonesia)
- **UI & Document Language:** Strictly **Bahasa Indonesia** (*Surat Bukti Gadai / SBG*, *Sewa Modal*, *Nasabah*, *Brankas*, *Pelunasan*, *Perpanjangan*, *Lelang*).
- **Units & Currency:**
  - Currency: **IDR (Rupiah)** — always stored as exact integers (`Decimal(15, 0)` in Prisma) and formatted with `id-ID` locale; never use floating-point arithmetic for monetary totals.
  - Gold weight: **Grams** (`Decimal(10, 3)`), tracking `grossWeightGrams`, `stoneDeductionGrams`, and `netWeightGrams`.
  - Purity: Karat enum `K24` (99.9%), `K22` (91.6%), `K18` (75.0%), `K14` (58.5%).
- **Appraisal & LTV:**
  - `appraisedValue = Math.floor(netWeightGrams * goldRatePerGram)`
  - `maxLoanAmount = Math.floor(appraisedValue * (maxLtvPercent / 100))`
  - Exceeding max LTV requires explicit `overrideLtv: true` by `KEPALA_CABANG` or `ADMIN`.
- **15-Day Slab *Sewa Modal* (Pegadaian-style):**
  - Default rate: `1.20%` per 15-day slab, `120` days max tenor, `15` days grace period.
  - `slabsUsed = Math.ceil(Math.max(1, elapsedDays) / 15)` (Day 1–15 = 1 slab, Day 16–30 = 2 slabs, Day 106–120 = 8 slabs).
  - Pure calculation logic lives in `apps/api/src/services/loanCalculator.ts` — keep it pure and unit-tested.
- **KYC:** Customer `nik` (KTP) must be exactly 16 digits and unique.
- **Loan Lifecycle:** `AKTIF` / `DIPERPANJANG` -> `JATUH_TEMPO` (past maturity) -> `SIAP_LELANG` (past grace period) -> `LELANG` (forfeited) or `LUNAS` (redeemed).

---

## RBAC Roles
| Role | Capabilities |
| :--- | :--- |
| `ADMIN` | Full access across all modules |
| `KEPALA_CABANG` | Gold rate updates, LTV overrides, loan/payment operations, forfeiture (`LELANG`) |
| `PENAKSIR` | Customer KYC, gold appraisal & SBG creation, vault check-in/relocation |
| `KASIR` | Customer KYC, payments (`SEWA_MODAL`, `CICIL_POKOK`, `PERPANJANGAN`, `PELUNASAN`), vault handover |

---

## Coding & Architectural Conventions
- **Multi-branch readiness:** Every domain table and query must stay scoped by `branchId` (single-branch MVP, multi-branch schema).
- **Transactional integrity:** Any state-changing financial or custody operation (creating SBG, recording payment, redemption, forfeiture, vault relocation) must run inside `prisma.$transaction` and write to `VaultLog` / `AuditLog` as appropriate.
- **Validation:** Validate all API request bodies with `zod` schemas.
- **Next.js Hydration:** Do not read `localStorage` (`getStoredUser()`) directly during component render; always read auth/role state inside `useEffect`.
- **Documents & Media:** Printable PDFs (*SBG* and *Bukti Pembayaran*) are generated server-side via `pdfkit` (`apps/api/src/services/pdfService.ts`). KTP and collateral photos use S3-compatible storage (`apps/api/src/services/storageService.ts`).

---

## Local Development & Verification
This environment runs Docker-first (Node.js may not be on the host `PATH`):

```powershell
# Build and start full stack (Postgres, SeaweedFS S3, API, Web)
docker compose up -d --build

# Run API unit tests (Vitest)
docker compose exec api npm test

# Inspect API logs (schema sync + seed output)
docker compose logs api --tail 50
```

### Local Service Endpoints
- **Web Back-Office:** `http://localhost:3000`
- **API Healthcheck:** `http://localhost:4000/api/health`
- **PostgreSQL (host port):** `localhost:55432` (container-internal: `postgres:5432`)
- **Local S3 (SeaweedFS):** `http://localhost:9000` (used locally in place of MinIO; AWS deployment uses Amazon S3)

### Seeded Demo Accounts (`Password123!`)
- `admin@gadaiemas.id` (`ADMIN`)
- `kepala.cabang@gadaiemas.id` (`KEPALA_CABANG`)
- `penaksir@gadaiemas.id` (`PENAKSIR`)
- `kasir@gadaiemas.id` (`KASIR`)
