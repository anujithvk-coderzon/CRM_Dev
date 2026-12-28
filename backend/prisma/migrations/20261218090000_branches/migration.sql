-- AlterEnum
ALTER TYPE "LeadEventType" ADD VALUE 'BRANCH_CHANGED';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "branches" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "branches_name_key" ON "branches"("name");

-- CreateIndex
CREATE INDEX "users_branchId_idx" ON "users"("branchId");

-- CreateIndex
CREATE INDEX "leads_branchId_idx" ON "leads"("branchId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Existing data goes into a "Main branch" so nothing is left without a branch.
-- The owner stays above all branches (branchId NULL).
INSERT INTO "branches" ("id", "name", "updatedAt")
SELECT gen_random_uuid()::text, 'Main branch', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "users");

UPDATE "users" SET "branchId" = (SELECT "id" FROM "branches" WHERE "name" = 'Main branch') WHERE "isOwner" = false;
UPDATE "leads" SET "branchId" = (SELECT "id" FROM "branches" WHERE "name" = 'Main branch');
