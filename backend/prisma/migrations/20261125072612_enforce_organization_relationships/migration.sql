
-- Enforce organization-scoped relationships safely.
-- Existing MemberRole records are preserved.

-- 1. Drop existing foreign keys that will be replaced.

ALTER TABLE "User"
DROP CONSTRAINT "User_branchId_fkey";

ALTER TABLE "member"
DROP CONSTRAINT "member_branchId_fkey";

ALTER TABLE "member"
DROP CONSTRAINT "member_userId_fkey";

ALTER TABLE "member_role"
DROP CONSTRAINT "member_role_memberId_fkey";

ALTER TABLE "member_role"
DROP CONSTRAINT "member_role_roleDefinitionId_fkey";

ALTER TABLE "organization_role"
DROP CONSTRAINT "organization_role_roleDefinitionId_fkey";


-- 2. Add organizationId as nullable first.

ALTER TABLE "member_role"
ADD COLUMN "organizationId" TEXT;


-- 3. Backfill from the associated Member.

UPDATE "member_role" mr
SET "organizationId" = m."organizationId"
FROM "member" m
WHERE mr."memberId" = m.id;


-- 4. Verify that every MemberRole received an organizationId.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "member_role"
        WHERE "organizationId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Migration stopped: some MemberRole records have no organizationId';
    END IF;
END $$;


-- 5. Make organizationId required.

ALTER TABLE "member_role"
ALTER COLUMN "organizationId" SET NOT NULL;


-- 6. Create compound unique indexes.

CREATE UNIQUE INDEX "Branch_id_corporationId_key"
ON "Branch"("id", "corporationId");

CREATE UNIQUE INDEX "User_id_corporationId_key"
ON "User"("id", "corporationId");

CREATE UNIQUE INDEX "member_id_organizationId_key"
ON "member"("id", "organizationId");

CREATE UNIQUE INDEX "organization_role_definition_id_organizationId_key"
ON "organization_role_definition"("id", "organizationId");


-- 7. Create MemberRole organization index.

CREATE INDEX "member_role_organizationId_idx"
ON "member_role"("organizationId");


-- 8. Add compound foreign keys.

ALTER TABLE "User"
ADD CONSTRAINT "User_branchId_corporationId_fkey"
FOREIGN KEY ("branchId", "corporationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT
ON UPDATE CASCADE;


ALTER TABLE "member"
ADD CONSTRAINT "member_userId_organizationId_fkey"
FOREIGN KEY ("userId", "organizationId")
REFERENCES "User"("id", "corporationId")
ON DELETE CASCADE
ON UPDATE CASCADE;


ALTER TABLE "member"
ADD CONSTRAINT "member_branchId_organizationId_fkey"
FOREIGN KEY ("branchId", "organizationId")
REFERENCES "Branch"("id", "corporationId")
ON DELETE RESTRICT
ON UPDATE CASCADE;


ALTER TABLE "member_role"
ADD CONSTRAINT "member_role_memberId_organizationId_fkey"
FOREIGN KEY ("memberId", "organizationId")
REFERENCES "member"("id", "organizationId")
ON DELETE CASCADE
ON UPDATE CASCADE;


ALTER TABLE "member_role"
ADD CONSTRAINT "member_role_roleDefinitionId_organizationId_fkey"
FOREIGN KEY ("roleDefinitionId", "organizationId")
REFERENCES "organization_role_definition"("id", "organizationId")
ON DELETE CASCADE
ON UPDATE CASCADE;


ALTER TABLE "organization_role"
ADD CONSTRAINT "organization_role_roleDefinitionId_organizationId_fkey"
FOREIGN KEY ("roleDefinitionId", "organizationId")
REFERENCES "organization_role_definition"("id", "organizationId")
ON DELETE CASCADE
ON UPDATE CASCADE;
