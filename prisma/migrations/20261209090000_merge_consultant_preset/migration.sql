-- "Consultant" and "Case officer" are now one role: Visa consultant (stored as SALES_PERSON).
UPDATE "User"
SET "access" = jsonb_build_object(
  'preset', 'SALES_PERSON',
  'scope', COALESCE("access"->>'scope', 'OWN'),
  'perms', '["dashboard.view","bookings.view","bookings.edit","customers.view","customers.create","customers.edit","applications.create","applications.edit","applications.status","documents.view","documents.review","documents.approve","documents.return","documents.upload","reports.view"]'::jsonb
)
WHERE "access"->>'preset' = 'CONSULTANT';
