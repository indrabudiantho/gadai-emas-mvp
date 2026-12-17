#!/bin/sh
set -e

if [ -z "$DATABASE_URL" ] && [ -n "$DB_HOST" ]; then
  export DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT:-5432}/${DB_NAME}?schema=public&sslmode=require"
fi

echo "Applying Prisma schema to PostgreSQL..."
npx prisma db push --skip-generate

if [ "${SEED_DEMO_DATA:-true}" = "true" ]; then
  echo "Seeding initial Gadai Emas data (idempotent)..."
  npx tsx prisma/seed.ts
else
  echo "Skipping demo seed (SEED_DEMO_DATA=false)."
fi

echo "Starting Gadai Emas API server..."
exec node dist/index.js

