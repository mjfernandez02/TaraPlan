-- Link existing public profiles to verified Supabase Auth identities.
ALTER TABLE app_users
  ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;
