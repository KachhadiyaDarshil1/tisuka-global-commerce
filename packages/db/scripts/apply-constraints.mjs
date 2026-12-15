import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

export async function applyPrepaidConstraints() {
  const statements = [
    // Strictly enforce PREPAID ONLY at PostgreSQL table level
    `ALTER TABLE orders DROP CONSTRAINT IF EXISTS chk_orders_prepaid_only`,
    `ALTER TABLE orders ADD CONSTRAINT chk_orders_prepaid_only CHECK (
      payment_type = 'PREPAID'
      AND payment_status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')
      AND upper(payment_method) NOT LIKE '%COD%'
      AND upper(payment_method) NOT LIKE '%CASH_ON_DELIVERY%'
      AND upper(payment_method) NOT LIKE '%PAY_ON_DELIVERY%'
      AND upper(payment_method) NOT LIKE '%PAY_LATER%'
      AND upper(payment_method) NOT LIKE '%POSTPAID%'
    )`,
    `ALTER TABLE payment_methods DROP CONSTRAINT IF EXISTS chk_payment_methods_prepaid_only`,
    `ALTER TABLE payment_methods ADD CONSTRAINT chk_payment_methods_prepaid_only CHECK (
      is_prepaid = true
      AND upper(code) NOT LIKE '%COD%'
      AND upper(code) NOT LIKE '%PAY_LATER%'
      AND upper(code) NOT LIKE '%POSTPAID%'
    )`,
    `ALTER TABLE payment_attempts DROP CONSTRAINT IF EXISTS chk_payment_attempts_prepaid_only`,
    `ALTER TABLE payment_attempts ADD CONSTRAINT chk_payment_attempts_prepaid_only CHECK (
      amount > 0
      AND upper(payment_method) NOT LIKE '%COD%'
      AND upper(payment_method) NOT LIKE '%PAY_LATER%'
      AND upper(payment_method) NOT LIKE '%POSTPAID%'
    )`,
    `ALTER TABLE payment_transactions DROP CONSTRAINT IF EXISTS chk_payment_tx_captured_amount`,
    `ALTER TABLE payment_transactions ADD CONSTRAINT chk_payment_tx_captured_amount CHECK (
      amount > 0 AND signature_valid = true
    )`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
  console.log('Applied PostgreSQL prepaid-only CHECK constraints.');
}

if (process.argv[1] && process.argv[1].endsWith('apply-constraints.mjs')) {
  applyPrepaidConstraints()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
