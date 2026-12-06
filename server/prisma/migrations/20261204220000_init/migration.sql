-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Theme" AS ENUM ('dark', 'light');

-- CreateEnum
CREATE TYPE "TransactionKind" AS ENUM ('income', 'expense');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('Food', 'Travel', 'Shopping', 'Bills', 'Education', 'Health', 'Others');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('UPI', 'Cash', 'Card', 'Bank transfer');

-- CreateEnum
CREATE TYPE "LoanDirection" AS ENUM ('lent', 'borrowed');

-- CreateEnum
CREATE TYPE "InterestType" AS ENUM ('none', 'simple');

-- CreateEnum
CREATE TYPE "RatePeriod" AS ENUM ('monthly', 'quarterly', 'yearly');

-- CreateEnum
CREATE TYPE "RepaymentKind" AS ENUM ('principal', 'interest');

-- CreateEnum
CREATE TYPE "SavingEntryType" AS ENUM ('contribution', 'withdrawal');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "email_normalized" VARCHAR(320) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "display_name" VARCHAR(40) NOT NULL DEFAULT 'Guest',
    "theme" "Theme" NOT NULL DEFAULT 'dark',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "last_used_at" TIMESTAMPTZ(6),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "TransactionKind" NOT NULL,
    "occurred_on" DATE NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "category" "ExpenseCategory",
    "payment_method" "PaymentMethod",
    "source" VARCHAR(80),
    "description" VARCHAR(120) NOT NULL DEFAULT '',
    "note" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "transactions_nonnegative_amount" CHECK ("amount_paise" >= 0),
    CONSTRAINT "transactions_kind_fields" CHECK (
        ("kind" = 'expense' AND "category" IS NOT NULL AND "payment_method" IS NOT NULL AND "source" IS NULL)
        OR
        ("kind" = 'income' AND "category" IS NULL AND "payment_method" IS NULL AND "source" IS NOT NULL)
    )
);

-- CreateTable
CREATE TABLE "loans" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "direction" "LoanDirection" NOT NULL,
    "person" VARCHAR(80) NOT NULL,
    "principal_paise" BIGINT NOT NULL,
    "start_date" DATE NOT NULL,
    "interest_type" "InterestType" NOT NULL,
    "rate_percent" DECIMAL(20,8) NOT NULL,
    "rate_period" "RatePeriod" NOT NULL,
    "due_date" DATE,
    "notes" VARCHAR(300),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "loans_nonnegative_principal" CHECK ("principal_paise" >= 0),
    CONSTRAINT "loans_nonnegative_rate" CHECK ("rate_percent" >= 0)
);

-- CreateTable
CREATE TABLE "repayments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "RepaymentKind" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "note" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "repayments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "repayments_nonnegative_amount" CHECK ("amount_paise" >= 0)
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "limit_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "budgets_nonnegative_limit" CHECK ("limit_paise" >= 0)
);

-- CreateTable
CREATE TABLE "savings_goals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "target_paise" BIGINT NOT NULL,
    "deadline" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "savings_goals_nonnegative_target" CHECK ("target_paise" >= 0)
);

-- CreateTable
CREATE TABLE "savings_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "type" "SavingEntryType" NOT NULL,
    "note" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "savings_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "savings_entries_nonnegative_amount" CHECK ("amount_paise" >= 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_normalized_key" ON "users"("email_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_token_hash_key" ON "refresh_sessions"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_replaced_by_id_key" ON "refresh_sessions"("replaced_by_id");

-- CreateIndex
CREATE INDEX "refresh_sessions_user_id_family_id_idx" ON "refresh_sessions"("user_id", "family_id");

-- CreateIndex
CREATE INDEX "refresh_sessions_expires_at_idx" ON "refresh_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "transactions_user_id_occurred_on_id_idx" ON "transactions"("user_id", "occurred_on" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transactions_user_id_kind_occurred_on_id_idx" ON "transactions"("user_id", "kind", "occurred_on" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transactions_user_id_category_occurred_on_idx" ON "transactions"("user_id", "category", "occurred_on" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "transactions_id_user_id_key" ON "transactions"("id", "user_id");

-- CreateIndex
CREATE INDEX "loans_user_id_direction_start_date_idx" ON "loans"("user_id", "direction", "start_date" DESC);

-- CreateIndex
CREATE INDEX "loans_user_id_due_date_idx" ON "loans"("user_id", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "loans_id_user_id_key" ON "loans"("id", "user_id");

-- CreateIndex
CREATE INDEX "repayments_user_id_loan_id_date_id_idx" ON "repayments"("user_id", "loan_id", "date", "id");

-- CreateIndex
CREATE INDEX "repayments_user_id_date_id_idx" ON "repayments"("user_id", "date" DESC, "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "repayments_id_user_id_key" ON "repayments"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_user_id_category_key" ON "budgets"("user_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_id_user_id_key" ON "budgets"("id", "user_id");

-- CreateIndex
CREATE INDEX "savings_goals_user_id_deadline_idx" ON "savings_goals"("user_id", "deadline");

-- CreateIndex
CREATE UNIQUE INDEX "savings_goals_id_user_id_key" ON "savings_goals"("id", "user_id");

-- CreateIndex
CREATE INDEX "savings_entries_user_id_goal_id_date_id_idx" ON "savings_entries"("user_id", "goal_id", "date", "id");

-- CreateIndex
CREATE INDEX "savings_entries_user_id_date_id_idx" ON "savings_entries"("user_id", "date" DESC, "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "savings_entries_id_user_id_key" ON "savings_entries"("id", "user_id");

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "refresh_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_loan_id_user_id_fkey" FOREIGN KEY ("loan_id", "user_id") REFERENCES "loans"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_goal_id_user_id_fkey" FOREIGN KEY ("goal_id", "user_id") REFERENCES "savings_goals"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
