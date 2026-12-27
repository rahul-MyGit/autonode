-- AlterTable
ALTER TABLE "WorkflowExecution" ADD COLUMN     "linkId" INTEGER,
ADD COLUMN     "submissionId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowExecution_linkId_submissionId_key" ON "WorkflowExecution"("linkId", "submissionId");

ALTER TABLE "WorkflowExecution" ADD CONSTRAINT "WorkflowExecution_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "PublicLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;
