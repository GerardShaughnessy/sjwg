-- Grace period for the sponsor model (Gerard and Greg, Dec 1, 2026).
-- Everyone shown on the public roster today (a public entry with a signed,
-- not voided Ethical Pledge in any version, alone or in the listing packet)
-- stays shown through January 31, 2027 without a sponsor donation.
-- Runs once; later pledge signers get no grace.
UPDATE "members" m
SET "sponsor_grace_until" = DATE '2027-01-31'
WHERE m."public" = true
  AND m."sponsor_grace_until" IS NULL
  AND EXISTS (
    SELECT 1 FROM "sign_requests" sr
    WHERE sr."member_id" = m."id"
      AND sr."status" = 'signed'
      AND sr."signed_at" IS NOT NULL
      AND sr."voided_at" IS NULL
      AND sr."doc_kind" IN ('listing-packet', 'ethical-pledge')
  );
