ALTER TABLE "LibraryDocument" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'OTHER';

-- Best guess for existing documents; staff can change it any time.
UPDATE "LibraryDocument" SET "category" = CASE
  WHEN "reuseKey" IN ('passport', 'photo', 'nic') OR "name" ~* '(passport|photo|national id|identity|nic\M)' THEN 'IDENTITY'
  WHEN "reuseKey" IN ('birth_certificate', 'marriage_certificate') OR "name" ~* '(birth|marriage|family|spouse|child)' THEN 'FAMILY'
  WHEN "name" ~* '(bank|statement|salary|payslip|income|tax|sponsor|fund)' THEN 'MONEY'
  WHEN "name" ~* '(employ|business|work|letter|leave|study|school|university|enrol)' THEN 'WORK'
  WHEN "name" ~* '(flight|hotel|itinerary|insurance|travel|ticket|accommodation|booking)' THEN 'TRAVEL'
  WHEN "name" ~* '(form|online|declaration|e ?visa|interview|apply|application)' THEN 'FORMS'
  ELSE 'OTHER' END;
