# Gadai Emas — Sistem Back-Office (MVP)

Aplikasi web back-office untuk operasional **Gadai Emas** (konvensi Indonesia: Gram, Karat `24K/22K/18K/14K`, Rupiah `IDR`, Sewa Modal per 15 hari, tenor maksimal 120 hari, KYC KTP/NIK), siap di-deploy ke **AWS** (ECS Fargate + RDS PostgreSQL + S3).

## Struktur Monorepo

- `apps/api` — Backend REST API (Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, PDFKit, AWS SDK v3 S3)
- `apps/web` — Frontend Back-Office (Next.js App Router, React, TypeScript, Tailwind CSS, Bahasa Indonesia)
- `infra` — Infrastructure as Code (AWS CDK TypeScript: VPC, RDS PostgreSQL, S3, ECR, ECS Fargate + ALB)

## Menjalankan Secara Lokal dengan Docker

```bash
docker compose up --build
```

Akses aplikasi:
- **Web Back-Office:** http://localhost:3000
- **API Healthcheck:** http://localhost:4000/api/health
- **MinIO Console:** http://localhost:9001 (`minioadmin` / `minioadmin123`)

### Akun Demo (Hasil Seed Otomatis)
| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `admin@gadaiemas.id` | `Password123!` |
| Kepala Cabang | `kepala.cabang@gadaiemas.id` | `Password123!` |
| Penaksir | `penaksir@gadaiemas.id` | `Password123!` |
| Kasir | `kasir@gadaiemas.id` | `Password123!` |

## Menjalankan Pengujian

```bash
npm --workspace apps/api test
```

## Deploy ke AWS (CDK)

```bash
cd infra
npm install
npx cdk bootstrap
npx cdk synth
npx cdk deploy
```
