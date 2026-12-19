CREATE TABLE "imports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "row_count" INTEGER NOT NULL,
    "inserted_count" INTEGER NOT NULL,
    "skipped_count" INTEGER NOT NULL,
    "total_income_paise" BIGINT NOT NULL DEFAULT 0,
    "total_expense_paise" BIGINT NOT NULL DEFAULT 0,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMPTZ(6),
    CONSTRAINT "imports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "imports_nonnegative_counts" CHECK (
        "row_count" >= 0 AND "inserted_count" >= 0 AND "skipped_count" >= 0
    ),
    CONSTRAINT "imports_nonnegative_totals" CHECK (
        "total_income_paise" >= 0 AND "total_expense_paise" >= 0
    )
);

ALTER TABLE "transactions"
    ALTER COLUMN "source" TYPE VARCHAR(200),
    ALTER COLUMN "description" TYPE VARCHAR(200),
    ADD COLUMN "record_source" VARCHAR(20) NOT NULL DEFAULT 'manual',
    ADD COLUMN "import_id" UUID,
    ADD COLUMN "external_ref" VARCHAR(120),
    ADD COLUMN "import_fingerprint" VARCHAR(64);

CREATE INDEX "imports_user_id_created_at_idx" ON "imports"("user_id", "created_at" DESC);
CREATE INDEX "transactions_import_id_idx" ON "transactions"("import_id");
CREATE UNIQUE INDEX "transactions_user_id_import_fingerprint_key"
    ON "transactions"("user_id", "import_fingerprint")
    WHERE "import_fingerprint" IS NOT NULL;

ALTER TABLE "imports"
    ADD CONSTRAINT "imports_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "transactions"
    ADD CONSTRAINT "transactions_import_id_fkey"
    FOREIGN KEY ("import_id") REFERENCES "imports"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "imports" ENABLE ROW LEVEL SECURITY;
