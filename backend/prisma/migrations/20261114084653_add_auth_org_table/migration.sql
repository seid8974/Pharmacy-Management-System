
-- ============================================================
-- SAFE BETTER AUTH ORGANIZATION MIGRATION
-- Preserve existing User, Session, Account and Verification.
-- ============================================================

-- 1. Add Better Auth Admin plugin fields to existing User table.

ALTER TABLE "User"
ADD COLUMN "role" TEXT,
ADD COLUMN "banned" BOOLEAN DEFAULT false,
ADD COLUMN "banReason" TEXT,
ADD COLUMN "banExpires" TIMESTAMP(3);

-- 2. Add Better Auth Organization plugin fields to existing Session.

ALTER TABLE "Session"
ADD COLUMN "activeOrganizationId" TEXT,
ADD COLUMN "impersonatedBy" TEXT;

-- 3. Create Organization table.

CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "metadata" TEXT,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- 4. Create Member table.

CREATE TABLE "member" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- 5. Create Invitation table.

CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviterId" TEXT NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- 6. Create OrganizationRole table.
-- Required for Better Auth dynamic access control.

CREATE TABLE "organization_role" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_role_pkey" PRIMARY KEY ("id")
);

-- 7. Create indexes.

CREATE UNIQUE INDEX "organization_slug_key"
ON "organization"("slug");

CREATE INDEX "member_organizationId_idx"
ON "member"("organizationId");

CREATE INDEX "member_userId_idx"
ON "member"("userId");

CREATE INDEX "invitation_organizationId_idx"
ON "invitation"("organizationId");

CREATE INDEX "invitation_email_idx"
ON "invitation"("email");

CREATE UNIQUE INDEX "organization_role_organizationId_role_key"
ON "organization_role"("organizationId", "role");

CREATE INDEX "organization_role_role_idx"
ON "organization_role"("role");

CREATE INDEX "organization_role_organizationId_idx"
ON "organization_role"("organizationId");

-- 8. Create foreign keys for Member.

ALTER TABLE "member"
ADD CONSTRAINT "member_organizationId_fkey"
FOREIGN KEY ("organizationId")
REFERENCES "organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "member"
ADD CONSTRAINT "member_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. Create foreign keys for Invitation.

ALTER TABLE "invitation"
ADD CONSTRAINT "invitation_organizationId_fkey"
FOREIGN KEY ("organizationId")
REFERENCES "organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invitation"
ADD CONSTRAINT "invitation_inviterId_fkey"
FOREIGN KEY ("inviterId")
REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- 10. Create foreign key for OrganizationRole.

ALTER TABLE "organization_role"
ADD CONSTRAINT "organization_role_organizationId_fkey"
FOREIGN KEY ("organizationId")
REFERENCES "organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- IMPORTANT:
-- Existing authentication tables and pharmacy foreign keys
-- are intentionally preserved.
-- ============================================================
