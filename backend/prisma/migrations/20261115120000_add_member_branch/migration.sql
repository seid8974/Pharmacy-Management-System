-- Add optional branch assignment to Better Auth Organization Member

ALTER TABLE "member"
ADD COLUMN "branchId" TEXT;

CREATE INDEX "member_branchId_idx"
ON "member"("branchId");

CREATE UNIQUE INDEX "member_organizationId_userId_key"
ON "member"("organizationId", "userId");

ALTER TABLE "member"
ADD CONSTRAINT "member_branchId_fkey"
FOREIGN KEY ("branchId")
REFERENCES "Branch"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;