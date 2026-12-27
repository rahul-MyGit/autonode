-- CreateTable
CREATE TABLE "PublicLink" (
    "id" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "workflowId" INTEGER NOT NULL,
    "nodeId" TEXT NOT NULL,
    "versionId" INTEGER NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicLink_token_key" ON "PublicLink"("token");

-- CreateIndex
CREATE INDEX "PublicLink_workflowId_nodeId_idx" ON "PublicLink"("workflowId", "nodeId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersion_workflowId_id_key" ON "WorkflowVersion"("workflowId", "id");

ALTER TABLE "PublicLink" ADD CONSTRAINT "PublicLink_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PublicLink" ADD CONSTRAINT "PublicLink_workflowId_versionId_fkey" FOREIGN KEY ("workflowId", "versionId") REFERENCES "WorkflowVersion"("workflowId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "active_trigger" ON "PublicLink"("workflowId", "nodeId") WHERE "revokedAt" IS NULL;
