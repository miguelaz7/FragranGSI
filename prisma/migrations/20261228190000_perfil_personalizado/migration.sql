-- Perfil do perfume personalizável (null = automático). Só acrescenta colunas.
ALTER TABLE "ProductInfo" ADD COLUMN "intensity" INTEGER,
ADD COLUMN "longevity" INTEGER,
ADD COLUMN "projection" INTEGER,
ADD COLUMN "sweetness" INTEGER,
ADD COLUMN "idealFor" TEXT;
