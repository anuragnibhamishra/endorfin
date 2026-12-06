ALTER TABLE "users"
ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "demo_expires_at" TIMESTAMPTZ(6);

CREATE INDEX "users_is_demo_demo_expires_at_idx" ON "users"("is_demo", "demo_expires_at");
