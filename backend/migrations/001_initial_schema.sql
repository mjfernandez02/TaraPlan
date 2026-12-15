-- Core TaraPlan records. Cascades keep deleted events and accounts clean.
CREATE TABLE app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 100),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  date_mode text NOT NULL CHECK (date_mode IN ('poll', 'fixed')),
  fixed_date date,
  voting_deadline date,
  owner_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  invite_token text NOT NULL UNIQUE,
  finalized_at timestamptz,
  final_date date,
  final_option_id uuid,
  event_time time,
  event_location text CHECK (char_length(event_location) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((date_mode = 'poll' AND fixed_date IS NULL) OR (date_mode = 'fixed' AND fixed_date IS NOT NULL)),
  CHECK ((finalized_at IS NULL AND final_date IS NULL) OR (finalized_at IS NOT NULL AND final_date IS NOT NULL))
);

CREATE TABLE plan_members (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id)
);
CREATE INDEX plan_members_by_user ON plan_members(user_id, plan_id);

CREATE TABLE invitation_responses (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  response text NOT NULL CHECK (response IN ('joined', 'declined')),
  responded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id)
);

CREATE TABLE plan_dates (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, local_date)
);

CREATE TABLE date_availability (
  plan_id uuid NOT NULL,
  local_date date NOT NULL,
  user_id uuid NOT NULL,
  replied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, local_date, user_id),
  FOREIGN KEY (plan_id, local_date) REFERENCES plan_dates(plan_id, local_date) ON DELETE CASCADE,
  FOREIGN KEY (plan_id, user_id) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE time_suggestions (
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  local_time time NOT NULL,
  suggested_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, local_time),
  FOREIGN KEY (plan_id, suggested_by) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE time_availability (
  plan_id uuid NOT NULL,
  local_time time NOT NULL,
  user_id uuid NOT NULL,
  replied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, local_time, user_id),
  FOREIGN KEY (plan_id, local_time) REFERENCES time_suggestions(plan_id, local_time) ON DELETE CASCADE,
  FOREIGN KEY (plan_id, user_id) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE plan_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 120),
  estimated_cost_per_person numeric(12,2) CHECK (estimated_cost_per_person IS NULL OR estimated_cost_per_person >= 0),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, id),
  FOREIGN KEY (plan_id, created_by) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE option_votes (
  plan_id uuid NOT NULL,
  option_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id),
  FOREIGN KEY (plan_id, option_id) REFERENCES plan_options(plan_id, id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id, user_id) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);
ALTER TABLE plans ADD CONSTRAINT plans_final_option_fk
  FOREIGN KEY (id, final_option_id) REFERENCES plan_options(plan_id, id) ON DELETE SET NULL (final_option_id);

CREATE TABLE plan_needs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 300),
  responsible_id uuid,
  status text NOT NULL DEFAULT 'needed' CHECK (status IN ('needed', 'offered', 'covered')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plan_id, responsible_id) REFERENCES plan_members(plan_id, user_id) ON DELETE SET NULL (responsible_id),
  FOREIGN KEY (plan_id, created_by) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE plan_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  responsible_id uuid,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'paid')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plan_id, responsible_id) REFERENCES plan_members(plan_id, user_id) ON DELETE SET NULL (responsible_id),
  FOREIGN KEY (plan_id, created_by) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE member_contributions (
  plan_id uuid NOT NULL,
  user_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'unmarked' CHECK (status IN ('unmarked', 'marked_paid')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id),
  FOREIGN KEY (plan_id, user_id) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE proof_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL,
  user_id uuid NOT NULL,
  object_key text NOT NULL UNIQUE,
  original_name text NOT NULL CHECK (char_length(original_name) <= 120),
  content_type text NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, user_id),
  FOREIGN KEY (plan_id, user_id) REFERENCES member_contributions(plan_id, user_id) ON DELETE CASCADE
);

CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  currency text NOT NULL DEFAULT 'PHP' CHECK (currency IN ('PHP', 'USD', 'SGD')),
  invite_code text NOT NULL UNIQUE,
  owner_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE group_members (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_by_user ON group_members(user_id, group_id);

CREATE TABLE group_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (char_length(note) BETWEEN 1 AND 100),
  amount_centavos bigint NOT NULL CHECK (amount_centavos > 0),
  paid_by uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE expense_shares (
  expense_id uuid NOT NULL REFERENCES group_expenses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  amount_centavos bigint NOT NULL CHECK (amount_centavos >= 0),
  PRIMARY KEY (expense_id, user_id)
);
