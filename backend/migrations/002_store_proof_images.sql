-- Proof photos are small (the API caps them at 2 MB), so keep the bytes
-- alongside their metadata and avoid requiring a separate object-storage key.
ALTER TABLE proof_assets
  ADD COLUMN IF NOT EXISTS image_data bytea;
