-- CreateTable
CREATE TABLE "agreements" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "thread_ts" TEXT NOT NULL,
    "message_ts" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "message_text" TEXT NOT NULL,
    "keywords" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_resurfaced_at" TIMESTAMP(3),
    "decay_dm_sent_at" TIMESTAMP(3),

    CONSTRAINT "agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thread_states" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "thread_ts" TEXT NOT NULL,
    "prompted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thread_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_rate_limits" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "date_bucket" TEXT NOT NULL,
    "prompt_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_rate_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resurface_cooldowns" (
    "id" TEXT NOT NULL,
    "agreement_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "resurfaced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resurface_cooldowns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agreements_channel_id_active_idx" ON "agreements"("channel_id", "active");

-- CreateIndex
CREATE INDEX "agreements_workspace_id_idx" ON "agreements"("workspace_id");

-- CreateIndex
CREATE INDEX "agreements_created_at_idx" ON "agreements"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "agreements_channel_id_message_ts_key" ON "agreements"("channel_id", "message_ts");

-- CreateIndex
CREATE UNIQUE INDEX "thread_states_channel_id_thread_ts_key" ON "thread_states"("channel_id", "thread_ts");

-- CreateIndex
CREATE UNIQUE INDEX "channel_rate_limits_channel_id_date_bucket_key" ON "channel_rate_limits"("channel_id", "date_bucket");

-- CreateIndex
CREATE INDEX "resurface_cooldowns_agreement_id_resurfaced_at_idx" ON "resurface_cooldowns"("agreement_id", "resurfaced_at");

-- CreateIndex
CREATE INDEX "resurface_cooldowns_channel_id_idx" ON "resurface_cooldowns"("channel_id");
