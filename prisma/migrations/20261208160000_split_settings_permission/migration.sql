-- "Settings: Manage" is now two switches. Anyone who had it keeps everything: add "Documents & checklists".
UPDATE "User"
SET "access" = jsonb_set("access", '{perms}', ("access"->'perms') || '["settings.documents"]'::jsonb)
WHERE jsonb_typeof("access"->'perms') = 'array'
  AND ("access"->'perms') ? 'settings.manage'
  AND NOT (("access"->'perms') ? 'settings.documents');
