BEGIN;

-- 1. Convert every existing Corporation into an Organization.
-- Keep the original ID so existing relationships can be migrated safely.

INSERT INTO "organization" (
    "id",
    "name",
    "slug",
    "createdAt",
    "metadata"
)
SELECT
    c."id",
    c."name",
    regexp_replace(lower(c."name"), '[^a-z0-9]+', '-', 'g')
        || '-' || substr(c."id", 1, 8),
    c."createdAt",
    json_build_object(
        'legacyCorporationId', c."id",
        'email', c."email",
        'phone', c."phone",
        'address', c."address"
    )::text
FROM "Corporation" c
ON CONFLICT ("id") DO NOTHING;

-- 2. Create an Organization membership for every existing staff user.
-- Preserve the existing branch assignment.
-- Keep all original UserRole records untouched.

INSERT INTO "member" (
    "id",
    "organizationId",
    "userId",
    "role",
    "branchId",
    "createdAt"
)
SELECT
    gen_random_uuid()::text,
    u."corporationId",
    u."id",
    COALESCE(
        (
            SELECT r."name"
            FROM "UserRole" ur
            JOIN "Role" r ON r."id" = ur."roleId"
            WHERE ur."userId" = u."id"
            ORDER BY
                CASE r."name"
                    WHEN 'HQ_ADMIN' THEN 1
                    WHEN 'BRANCH_MANAGER' THEN 2
                    WHEN 'PHARMACIST' THEN 3
                    WHEN 'INVENTORY_MANAGER' THEN 4
                    WHEN 'CASHIER' THEN 5
                    ELSE 6
                END
            LIMIT 1
        ),
        'member'
    ),
    u."branchId",
    u."createdAt"
FROM "User" u
ON CONFLICT ("organizationId", "userId") DO NOTHING;

COMMIT;