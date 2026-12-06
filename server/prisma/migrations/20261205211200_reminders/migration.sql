CREATE TYPE "ReminderType" AS ENUM ('principal', 'interest');
CREATE TYPE "ReminderChannel" AS ENUM ('in_app', 'email');
CREATE TYPE "ReminderDeliveryStatus" AS ENUM ('pending', 'sent', 'failed');

CREATE TABLE "reminder_preferences" (
    "user_id" UUID NOT NULL,
    "time_zone" VARCHAR(100) NOT NULL DEFAULT 'Asia/Kolkata',
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT false,
    "lead_days" INTEGER[] NOT NULL DEFAULT ARRAY[3, 0]::INTEGER[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminder_preferences_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "type" "ReminderType" NOT NULL,
    "due_date" DATE NOT NULL,
    "lead_days" INTEGER NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reminders_nonnegative_amount" CHECK ("amount_paise" >= 0)
);

CREATE TABLE "reminder_deliveries" (
    "id" UUID NOT NULL,
    "reminder_id" UUID NOT NULL,
    "channel" "ReminderChannel" NOT NULL,
    "status" "ReminderDeliveryStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminder_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "reminders_user_id_loan_id_type_due_date_lead_days_key"
    ON "reminders"("user_id", "loan_id", "type", "due_date", "lead_days");
CREATE INDEX "reminders_user_id_read_at_due_date_idx"
    ON "reminders"("user_id", "read_at", "due_date");
CREATE UNIQUE INDEX "reminder_deliveries_reminder_id_channel_key"
    ON "reminder_deliveries"("reminder_id", "channel");
CREATE INDEX "reminder_deliveries_status_next_attempt_at_idx"
    ON "reminder_deliveries"("status", "next_attempt_at");

ALTER TABLE "reminder_preferences"
    ADD CONSTRAINT "reminder_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reminders"
    ADD CONSTRAINT "reminders_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reminders"
    ADD CONSTRAINT "reminders_loan_id_user_id_fkey"
    FOREIGN KEY ("loan_id", "user_id") REFERENCES "loans"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reminder_deliveries"
    ADD CONSTRAINT "reminder_deliveries_reminder_id_fkey"
    FOREIGN KEY ("reminder_id") REFERENCES "reminders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
