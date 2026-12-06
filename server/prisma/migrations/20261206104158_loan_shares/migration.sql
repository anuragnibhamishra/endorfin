CREATE TABLE "loan_shares" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "loan_shares_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "loan_shares_token_hash_key" ON "loan_shares"("token_hash");
CREATE INDEX "loan_shares_loan_id_revoked_at_idx" ON "loan_shares"("loan_id", "revoked_at");
CREATE INDEX "loan_shares_expires_at_idx" ON "loan_shares"("expires_at");

ALTER TABLE "loan_shares"
ADD CONSTRAINT "loan_shares_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "loan_shares"
ADD CONSTRAINT "loan_shares_loan_id_user_id_fkey"
FOREIGN KEY ("loan_id", "user_id") REFERENCES "loans"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
