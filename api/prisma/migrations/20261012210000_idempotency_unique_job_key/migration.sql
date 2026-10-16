-- Enforce the client-generated job key at the database layer so parallel
-- requests cannot create duplicate jobs for the same client and request key.
-- Fail explicitly if legacy duplicates exist; never delete customer jobs silently.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Job"
    WHERE "clientGeneratedUuid" IS NOT NULL
    GROUP BY "clientId", "clientGeneratedUuid"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate Job(clientId, clientGeneratedUuid) values exist. Reconcile these records before applying migration 20261012210000_idempotency_unique_job_key.';
  END IF;
END $$;

CREATE UNIQUE INDEX "Job_clientId_clientGeneratedUuid_key"
  ON "Job"("clientId", "clientGeneratedUuid");
