-- Preenchido só nos estúdios de demonstração: depois desta hora, a fila apaga o estúdio.
ALTER TABLE "studios" ADD COLUMN "demo_expires_at" TIMESTAMP(3);
CREATE INDEX "studios_demo_expires_at_idx" ON "studios"("demo_expires_at");
