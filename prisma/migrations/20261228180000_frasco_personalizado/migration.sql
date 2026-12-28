-- Frasco ilustrado personalizável por perfume (null = automático). Só acrescenta colunas.
ALTER TABLE "ProductInfo" ADD COLUMN "bottleLiquid" TEXT,
ADD COLUMN "bottleShape" TEXT,
ADD COLUMN "bottleCap" TEXT,
ADD COLUMN "bottleLabel" TEXT,
ADD COLUMN "bottleLabelColor" TEXT;
