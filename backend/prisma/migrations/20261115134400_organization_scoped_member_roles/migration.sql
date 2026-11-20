
BEGIN;

-- 1. Remove the previous unique constraint/index
DROP INDEX IF EXISTS "organization_role_organizationId_role_key";

-- 2. Allow multiple permissions per organization role
CREATE UNIQUE INDEX IF NOT EXISTS
"organization_role_organizationId_role_permission_key"
ON "organization_role" ("organizationId", "role", "permission");

-- 3. Create organization member roles
CREATE TABLE IF NOT EXISTS "member_role" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "member_role_pkey" PRIMARY KEY ("id")
);

-- 4. Create indexes
CREATE UNIQUE INDEX IF NOT EXISTS
"member_role_memberId_role_key"
ON "member_role" ("memberId", "role");

CREATE INDEX IF NOT EXISTS
"member_role_role_idx"
ON "member_role" ("role");

-- 5. Create foreign key
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'member_role_memberId_fkey'
    ) THEN
        ALTER TABLE "member_role"
        ADD CONSTRAINT "member_role_memberId_fkey"
        FOREIGN KEY ("memberId")
        REFERENCES "member"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- 6. Copy primary membership roles
INSERT INTO "member_role" ("id", "memberId", "role", "createdAt")
SELECT gen_random_uuid()::text, m."id", m."role", CURRENT_TIMESTAMP
FROM "member" m
WHERE m."role" IS NOT NULL
ON CONFLICT ("memberId", "role") DO NOTHING;

-- 7. Copy additional existing role assignments
INSERT INTO "member_role" ("id", "memberId", "role", "createdAt")
SELECT gen_random_uuid()::text, m."id", r."name", CURRENT_TIMESTAMP
FROM "member" m
JOIN "UserRole" ur ON ur."userId" = m."userId"
JOIN "Role" r ON r."id" = ur."roleId"
ON CONFLICT ("memberId", "role") DO NOTHING;

-- 8. Copy permissions into organization-scoped roles
INSERT INTO "organization_role"
    ("id", "organizationId", "role", "permission", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    m."organizationId",
    r."name",
    p."name",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "member" m
JOIN "UserRole" ur ON ur."userId" = m."userId"
JOIN "Role" r ON r."id" = ur."roleId"
JOIN "RolePermission" rp ON rp."roleId" = r."id"
JOIN "Permission" p ON p."id" = rp."permissionId"
ON CONFLICT ("organizationId", "role", "permission") DO NOTHING;

COMMIT;
