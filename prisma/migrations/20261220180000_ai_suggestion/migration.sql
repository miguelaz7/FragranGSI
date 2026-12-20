
-- CreateTable
CREATE TABLE "AiSuggestion" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "batchId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sapProduct" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "metrics" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "message" TEXT,
    "appliedAt" TIMESTAMP(3),

    CONSTRAINT "AiSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiSuggestion_status_idx" ON "AiSuggestion"("status");


-- Como as outras tabelas (migração rls_sem_data_api): RLS ligado e sem políticas
ALTER TABLE "AiSuggestion" ENABLE ROW LEVEL SECURITY;
