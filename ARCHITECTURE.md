# ARCHITECTURE.md — Gadai Emas (Gold Pawn Shop MVP)

This document describes the system architecture, data model, core workflows, and AWS deployment topology for the **Gadai Emas** back-office application. For coding conventions and business rule formulas, see [GEMINI.md](GEMINI.md).

---

## 1. High-Level System Architecture

The application is a containerized TypeScript monorepo (`apps/web`, `apps/api`, `infra`) designed to run identically in local Docker Compose and on AWS ECS Fargate.

```mermaid
flowchart LR
    User["Staff Browser (Admin / Kepala Cabang / Penaksir / Kasir)"]

    subgraph Compute["Application Tier"]
        Web["Next.js 15 App Router (apps/web :3000)"]
        API["Express + TypeScript API (apps/api :4000)"]
    end

    subgraph Data["Persistence & Storage Tier"]
        DB[("PostgreSQL 16 (Prisma ORM)")]
        S3[("Object Storage (SeaweedFS Local / Amazon S3)")]
    end

    User -- "HTTPS / HTTP" --> Web
    Web -- "REST JSON + JWT Bearer" --> API
    API -- "ACID Transactions" --> DB
    API -- "Upload & Presigned URLs" --> S3
    User -. "View KTP / Gold Photos" .-> S3
```

### Component Responsibilities
| Layer | Package | Responsibility |
| :--- | :--- | :--- |
| **Web UI** | `apps/web` | Bahasa Indonesia staff back-office (Dasbor, Nasabah & KYC, Harga Emas, Gadai Baru calculator, Detail SBG & Pembayaran, Brankas). |
| **REST API** | `apps/api` | Authentication & RBAC, Zod validation, pure 15-day slab interest calculator, atomic Prisma transactions, S3 media handling, and PDFKit document generation (*SBG* & *Bukti Pembayaran*). |
| **Database** | PostgreSQL 16 | Relational source of truth for customers, gold rates, loans, collateral items, vault custody logs, payments, and audit trails. |
| **Object Storage** | SeaweedFS / Amazon S3 | Private storage for KTP scans and gold collateral photos, accessed via time-limited presigned URLs. |
| **IaC** | `infra` | AWS CDK TypeScript stack provisioning VPC, RDS PostgreSQL, S3, Secrets Manager, and ALB ECS Fargate services. |

---

## 2. Database Entity-Relationship Diagram (ERD)

All domain entities carry `branchId` to support future multi-branch expansion while operating as a single-branch MVP.

```mermaid
erDiagram
    Branch ||--o{ User : employs
    Branch ||--o{ Customer : serves
    Branch ||--o{ GoldRate : configures
    Branch ||--o{ PawnLoan : issues
    Branch ||--o{ CollateralItem : stores
    Branch ||--o{ Payment : records
    Branch ||--o{ AuditLog : tracks

    User ||--o{ RefreshToken : holds
    User ||--o{ PawnLoan : appraises
    User ||--o{ Payment : processes
    User ||--o{ VaultLog : performs

    Customer ||--o{ PawnLoan : owns
    PawnLoan ||--o{ CollateralItem : secured_by
    PawnLoan ||--o{ Payment : receives
    CollateralItem ||--o{ VaultLog : custody_history
```

### Key Integrity Guarantees
- **Monetary Precision:** All IDR amounts (`principalAmount`, `outstandingPrincipal`, `appraisedValue`, `amount`, etc.) are stored as `Decimal(15, 0)` (exact integers) to prevent floating-point drift.
- **Gold Weights:** Stored as `Decimal(10, 3)` (milligram precision) for `grossWeightGrams`, `stoneDeductionGrams`, and `netWeightGrams`.
- **Unique Identifiers:** `Customer.nik` (16-digit KTP), `PawnLoan.ticketNumber` (`SBG-...`), `CollateralItem.sealCode` (`SGL-...`), and `Payment.receiptNumber` (`KWT-...`) are enforced unique at the database level.

---

## 3. Loan & Collateral Lifecycle

```mermaid
stateDiagram-v2
    [*] --> AKTIF : Terbitkan SBG (Pencairan + Masuk Brankas)

    AKTIF --> DIPERPANJANG : Perpanjangan (+120 hari tenor)
    DIPERPANJANG --> DIPERPANJANG : Perpanjangan berikutnya

    AKTIF --> JATUH_TEMPO : Lewat tanggal jatuh tempo
    DIPERPANJANG --> JATUH_TEMPO : Lewat tanggal jatuh tempo

    JATUH_TEMPO --> DIPERPANJANG : Bayar sewa modal & perpanjang
    JATUH_TEMPO --> SIAP_LELANG : Lewat masa tenggang (15 hari)

    AKTIF --> LUNAS : Pelunasan (Barang diserahkan)
    DIPERPANJANG --> LUNAS : Pelunasan (Barang diserahkan)
    JATUH_TEMPO --> LUNAS : Pelunasan (Barang diserahkan)
    SIAP_LELANG --> LUNAS : Pelunasan sebelum penetapan lelang

    SIAP_LELANG --> LELANG : Penetapan Lelang (Kepala Cabang / Admin)

    LUNAS --> [*]
    LELANG --> [*]
```

*Note:* `JATUH_TEMPO` and `SIAP_LELANG` are dynamically evaluated on read against `maturityDate` and `gracePeriodEndDate` in `apps/api/src/services/loanCalculator.ts`, ensuring overdue status is always accurate even without a background batch job.

---

## 4. Core Transactional Flows

### New Pawn Issuance (Gadai Baru) & Redemption (Pelunasan)

```mermaid
sequenceDiagram
    actor Staff as Penaksir / Kasir
    participant Web as Next.js UI
    participant API as Express API
    participant DB as PostgreSQL (Prisma $transaction)
    participant S3 as SeaweedFS / S3

    Staff->>Web: Upload KTP / Gold Photos
    Web->>API: POST /api/uploads (multipart)
    API->>S3: PutObject (private key)
    S3-->>API: Stored key + presigned URL
    API-->>Web: { key, url }

    Staff->>Web: Submit Gadai Baru (SBG)
    Web->>API: POST /api/loans
    API->>API: Validate Zod + RBAC + LTV Cap
    API->>DB: BEGIN TRANSACTION
    API->>DB: Create PawnLoan + CollateralItems
    API->>DB: Create VaultLog (MASUK_BRANKAS)
    API->>DB: Create Payment (PENCAIRAN) + AuditLog
    DB-->>API: COMMIT
    API-->>Web: 201 Created (SBG)

    Staff->>Web: Click "Cetak SBG (PDF)"
    Web->>API: GET /api/loans/:id/pdf
    API-->>Web: application/pdf binary stream
```

### Authentication & Token Rotation
1. `POST /api/auth/login` verifies `bcryptjs` password hash and issues a short-lived JWT **Access Token** (`15m`) plus a persisted **Refresh Token** (`7d`).
2. When the frontend receives `401 Unauthorized`, `apps/web/src/lib/api.ts` automatically calls `POST /api/auth/refresh`, which revokes the old refresh token and issues a rotated pair inside a transaction.
3. Role-based access control (`requireRole`) enforces permissions per route (`ADMIN`, `KEPALA_CABANG`, `PENAKSIR`, `KASIR`).

---

## 5. Local vs. AWS Deployment Mapping

Defined in [docker-compose.yml](docker-compose.yml) (local) and [infra/lib/gadai-emas-stack.ts](infra/lib/gadai-emas-stack.ts) (AWS CDK).

```mermaid
flowchart TB
    subgraph AWS["AWS Cloud (GadaiEmasStack - VPC 2 AZs)"]
        subgraph Public["Public Subnets"]
            ALB_W["Web ALB"]
            ALB_A["API ALB"]
            NAT["NAT Gateway"]
        end
        subgraph PrivateApp["Private App Subnets"]
            ECS_W["ECS Fargate: Web (:3000)"]
            ECS_A["ECS Fargate: API (:4000)"]
        end
        subgraph PrivateDb["Private Isolated Subnets"]
            RDS[("Amazon RDS PostgreSQL 16")]
        end
        S3_AWS[("Amazon S3 (Encrypted, Private)")]
        SM["AWS Secrets Manager (DB + JWT)"]
    end

    ALB_W --> ECS_W
    ALB_A --> ECS_A
    ECS_W --> ALB_A
    ECS_A --> RDS
    ECS_A --> S3_AWS
    ECS_A --> SM
```

| Concern | Local Development (`docker-compose.yml`) | AWS Production (`infra/lib/gadai-emas-stack.ts`) |
| :--- | :--- | :--- |
| **Web Hosting** | Docker container (`localhost:3000`) | ECS Fargate behind Application Load Balancer |
| **API Hosting** | Docker container (`localhost:4000`) | ECS Fargate behind Application Load Balancer (`/api/health`) |
| **Database** | PostgreSQL 16 container (`localhost:55432`) | Amazon RDS PostgreSQL 16 in Private Isolated Subnets |
| **Object Storage** | SeaweedFS S3 container (`localhost:9000`) | Private encrypted Amazon S3 bucket (IAM task role access) |
| **Secrets** | Environment variables in Compose / `.env` | AWS Secrets Manager (`gadai-emas/db-credentials`, `gadai-emas/jwt-secrets`) |

---

## 6. Production Hardening Roadmap (Post-MVP)
Before handling real customer funds in production, consider enabling:
1. **TLS/HTTPS & Custom Domain:** Attach ACM certificates to both ALBs and restrict `CORS_ORIGIN` to the production web domain.
2. **Database High Availability:** Enable `multiAz: true`, `deletionProtection: true`, and automated Prisma migrations (`prisma migrate deploy`) instead of `prisma db push`.
3. **Network & Edge Security:** Place AWS WAF in front of the ALBs and consolidate Web + API behind a single ALB with path-based routing (`/api/*` -> API target group).
4. **Scheduled Overdue Notifications:** Add an Amazon EventBridge schedule + Lambda/worker to send WhatsApp/SMS reminders before `maturityDate` and `gracePeriodEndDate`.
5. **Audit & Compliance:** Stream `AuditLog` and CloudWatch container logs to immutable long-term storage (S3 Object Lock) for regulatory compliance.
