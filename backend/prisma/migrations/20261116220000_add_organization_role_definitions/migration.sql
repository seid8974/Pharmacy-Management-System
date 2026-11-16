
-- Create organization-specific role definitions
CREATE TABLE "organization_role_definition" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_role_definition_pkey"
        PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organization_role_definition_organizationId_name_key"
ON "organization_role_definition"("organizationId", "name");

CREATE INDEX "organization_role_definition_organizationId_idx"
ON "organization_role_definition"("organizationId");

ALTER TABLE "organization_role_definition"
ADD CONSTRAINT "organization_role_definition_organizationId_fkey"
FOREIGN KEY ("organizationId")
REFERENCES "organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Copy the five predefined roles into every organization.
INSERT INTO "organization_role_definition"
    ("id", "organizationId", "name", "description", "isSystem", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    o."id",
    r."name",
    r."description",
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "organization" o
CROSS JOIN "Role" r
WHERE r."name" IN (
    'HQ_ADMIN',
    'BRANCH_MANAGER',
    'PHARMACIST',
    'CASHIER',
    'INVENTORY_MANAGER'
)
ON CONFLICT ("organizationId", "name") DO NOTHING;
