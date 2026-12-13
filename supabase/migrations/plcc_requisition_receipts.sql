-- Dec 13 2026: several receipts / quotes per requisition (up to 5), from the moment it is raised.
-- Each entry: { "path", "name", "mime", "uploadedBy", "uploadedAt" } in the private department-receipts bucket.
ALTER TABLE public.department_requisitions
  ADD COLUMN IF NOT EXISTS receipts jsonb NOT NULL DEFAULT '[]'::jsonb;
