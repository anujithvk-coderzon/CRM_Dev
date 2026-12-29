-- The permission key "branches.view" was renamed to "branches.management": carry it over on existing roles.
UPDATE "roles" SET "permissions" = array_replace("permissions", 'branches.view', 'branches.management');
