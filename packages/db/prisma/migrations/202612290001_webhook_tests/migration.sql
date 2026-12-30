ALTER TABLE "PublicLink"
    ALTER COLUMN "versionId" DROP NOT NULL,
    ADD COLUMN "expiresAt" TIMESTAMP(3),
    ADD COLUMN "draft" JSONB,
    ADD CONSTRAINT "link_source" CHECK (
        ("versionId" IS NOT NULL AND "expiresAt" IS NULL AND "draft" IS NULL)
        OR ("versionId" IS NULL AND "expiresAt" IS NOT NULL AND "draft" IS NOT NULL)
    );

DROP INDEX "active_trigger";
CREATE UNIQUE INDEX "active_trigger" ON "PublicLink"("workflowId", "nodeId")
    WHERE "revokedAt" IS NULL AND "expiresAt" IS NULL;
CREATE UNIQUE INDEX "test_trigger" ON "PublicLink"("workflowId", "nodeId")
    WHERE "revokedAt" IS NULL AND "expiresAt" IS NOT NULL;
