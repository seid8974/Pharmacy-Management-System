
-- Add role definition references
ALTER TABLE "member_role"
ADD COLUMN "roleDefinitionId" TEXT;

ALTER TABLE "organization_role"
ADD COLUMN "roleDefinitionId" TEXT;

-- Link existing staff role assignments
UPDATE "member_role" mr
SET "roleDefinitionId" = rd.id
FROM "member" m, "organization_role_definition" rd
WHERE mr."memberId" = m.id
  AND rd."organizationId" = m."organizationId"
  AND rd.name = mr.role;

-- Link existing permission records
UPDATE "organization_role" r
SET "roleDefinitionId" = rd.id
FROM "organization_role_definition" rd
WHERE rd."organizationId" = r."organizationId"
  AND rd.name = r.role;

-- Require every record to have a definition
ALTER TABLE "member_role"
ALTER COLUMN "roleDefinitionId" SET NOT NULL;

ALTER TABLE "organization_role"
ALTER COLUMN "roleDefinitionId" SET NOT NULL;

-- Add foreign keys
ALTER TABLE "member_role"
ADD CONSTRAINT "member_role_roleDefinitionId_fkey"
FOREIGN KEY ("roleDefinitionId")
REFERENCES "organization_role_definition"(id)
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "organization_role"
ADD CONSTRAINT "organization_role_roleDefinitionId_fkey"
FOREIGN KEY ("roleDefinitionId")
REFERENCES "organization_role_definition"(id)
ON DELETE CASCADE ON UPDATE CASCADE;

-- Add indexes
CREATE INDEX "member_role_roleDefinitionId_idx"
ON "member_role"("roleDefinitionId");

CREATE UNIQUE INDEX "member_role_memberId_roleDefinitionId_key"
ON "member_role"("memberId", "roleDefinitionId");

CREATE INDEX "organization_role_roleDefinitionId_idx"
ON "organization_role"("roleDefinitionId");

CREATE UNIQUE INDEX "organization_role_roleDefinitionId_permission_key"
ON "organization_role"("roleDefinitionId", "permission");

