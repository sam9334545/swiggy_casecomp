export const TIFFIN_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS tiffin_providers (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  kitchen_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  story TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Jamshedpur',
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  locality TEXT NOT NULL,
  years_experience INTEGER NOT NULL DEFAULT 3,
  diet_types_json TEXT NOT NULL DEFAULT '["veg"]',
  meal_types_json TEXT NOT NULL DEFAULT '["breakfast","lunch","dinner"]',
  image_url TEXT NOT NULL,
  breakfast_price_minor INTEGER NOT NULL DEFAULT 5000 CHECK (breakfast_price_minor >= 0),
  lunch_price_minor INTEGER NOT NULL DEFAULT 8000 CHECK (lunch_price_minor >= 0),
  dinner_price_minor INTEGER NOT NULL DEFAULT 8500 CHECK (dinner_price_minor >= 0),
  trial_price_minor INTEGER NOT NULL DEFAULT 7500 CHECK (trial_price_minor >= 0),
  daily_capacity INTEGER NOT NULL DEFAULT 80 CHECK (daily_capacity > 0),
  breakfast_capacity INTEGER NOT NULL DEFAULT 30 CHECK (breakfast_capacity >= 0),
  lunch_capacity INTEGER NOT NULL DEFAULT 50 CHECK (lunch_capacity >= 0),
  dinner_capacity INTEGER NOT NULL DEFAULT 50 CHECK (dinner_capacity >= 0),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  hygiene_verified INTEGER NOT NULL DEFAULT 0,
  hygiene_verified_by TEXT,
  hygiene_notes TEXT,
  on_time_delivery_pct REAL,
  meal_consistency_score REAL,
  container_return_rate REAL,
  accepting_subscriptions INTEGER NOT NULL DEFAULT 1,
  data_source TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_provider_verifications (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id) ON DELETE CASCADE,
  verified_by_user_id TEXT NOT NULL REFERENCES users(id),
  verification_type TEXT NOT NULL CHECK (verification_type IN ('hygiene', 'approval', 'suspension', 'rejection')),
  outcome TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_provider_service_areas (
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id) ON DELETE CASCADE,
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  PRIMARY KEY (provider_id, hostel_id)
);

CREATE TABLE IF NOT EXISTS tiffin_weekly_menus (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner')),
  dish_name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_veg INTEGER NOT NULL DEFAULT 1,
  calories_kcal INTEGER,
  protein_grams INTEGER,
  image_url TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider_id, day_of_week, meal_type)
);

CREATE TABLE IF NOT EXISTS tiffin_subscriptions (
  id TEXT PRIMARY KEY,
  subscription_code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id),
  duration TEXT NOT NULL CHECK (duration IN ('daily','weekly','monthly')),
  meal_combo TEXT NOT NULL CHECK (meal_combo IN ('breakfast','lunch','dinner','breakfast_lunch','lunch_dinner','all_three')),
  diet_pref TEXT NOT NULL CHECK (diet_pref IN ('veg','non_veg','mixed')),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  room_or_block TEXT NOT NULL DEFAULT 'Lobby',
  delivery_window TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  pause_start_date TEXT,
  pause_end_date TEXT,
  status TEXT NOT NULL CHECK (status IN ('active','paused','expired','cancelled')),
  total_meals INTEGER NOT NULL CHECK (total_meals > 0),
  consumed_meals INTEGER NOT NULL DEFAULT 0,
  skipped_meals INTEGER NOT NULL DEFAULT 0,
  remaining_meals INTEGER NOT NULL CHECK (remaining_meals >= 0),
  price_per_meal_minor INTEGER NOT NULL CHECK (price_per_meal_minor >= 0),
  subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor >= 0),
  discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  deposit_minor INTEGER NOT NULL DEFAULT 0 CHECK (deposit_minor >= 0),
  total_paid_minor INTEGER NOT NULL CHECK (total_paid_minor >= 0),
  include_reusable_container INTEGER NOT NULL DEFAULT 1,
  group_id TEXT,
  from_trial_id TEXT,
  is_demo_payment INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_subscription_meals (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES tiffin_subscriptions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id),
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  service_date TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner')),
  delivery_window TEXT NOT NULL,
  dish_name_snapshot TEXT NOT NULL,
  is_veg INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('scheduled','preparing','packed','ready','dispatched','delivered','skipped','rescheduled','cancelled')),
  cutoff_at TEXT NOT NULL,
  skip_reason TEXT,
  rescheduled_from_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_trial_orders (
  id TEXT PRIMARY KEY,
  trial_code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id),
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner')),
  dish_name_snapshot TEXT NOT NULL,
  service_date TEXT NOT NULL,
  delivery_window TEXT NOT NULL,
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  status TEXT NOT NULL CHECK (status IN ('ordered','preparing','delivered','reviewed','converted')),
  feedback_rating INTEGER CHECK (feedback_rating IS NULL OR (feedback_rating >= 1 AND feedback_rating <= 5)),
  feedback_comment TEXT,
  discount_percent INTEGER NOT NULL DEFAULT 10,
  converted_subscription_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_reviews (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id),
  verified_source_type TEXT NOT NULL CHECK (verified_source_type IN ('subscription_meal','trial_order')),
  verified_source_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  food_quality_rating INTEGER NOT NULL CHECK (food_quality_rating >= 1 AND food_quality_rating <= 5),
  accuracy_rating INTEGER NOT NULL CHECK (accuracy_rating >= 1 AND accuracy_rating <= 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE (student_id, verified_source_type, verified_source_id)
);

CREATE TABLE IF NOT EXISTS tiffin_score_snapshots (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id) ON DELETE CASCADE,
  overall_score REAL,
  food_quality_score REAL,
  hygiene_score REAL,
  delivery_consistency_score REAL,
  meal_consistency_score REAL,
  container_return_score REAL,
  verified_review_count INTEGER NOT NULL DEFAULT 0,
  verified_order_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_containers (
  id TEXT PRIMARY KEY,
  container_code TEXT NOT NULL UNIQUE,
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id),
  student_id TEXT REFERENCES students(id),
  subscription_id TEXT REFERENCES tiffin_subscriptions(id),
  status TEXT NOT NULL CHECK (status IN (
    'available','assigned','prepared','dispatched','delivered',
    'return_requested','collected','returned_to_provider',
    'cleaning','ready_for_reuse','damaged','lost'
  )),
  deposit_minor INTEGER NOT NULL DEFAULT 15000,
  deposit_status TEXT NOT NULL DEFAULT 'held' CHECK (deposit_status IN ('held','refund_eligible','refunded','forfeited')),
  return_due_date TEXT,
  reuse_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_container_events (
  id TEXT PRIMARY KEY,
  container_id TEXT NOT NULL REFERENCES tiffin_containers(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_green_rewards (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  container_id TEXT REFERENCES tiffin_containers(id),
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_groups (
  id TEXT PRIMARY KEY,
  group_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  creator_student_id TEXT NOT NULL REFERENCES students(id),
  provider_id TEXT NOT NULL REFERENCES tiffin_providers(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  duration TEXT NOT NULL CHECK (duration IN ('daily','weekly','monthly')),
  meal_combo TEXT NOT NULL CHECK (meal_combo IN ('breakfast','lunch','dinner','breakfast_lunch','lunch_dinner','all_three')),
  min_members INTEGER NOT NULL DEFAULT 3 CHECK (min_members >= 2),
  discount_percent INTEGER NOT NULL DEFAULT 12,
  status TEXT NOT NULL DEFAULT 'forming' CHECK (status IN ('forming','confirmed','cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_group_members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES tiffin_groups(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id),
  diet_pref TEXT NOT NULL DEFAULT 'veg' CHECK (diet_pref IN ('veg','non_veg','mixed')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid')),
  subscription_id TEXT REFERENCES tiffin_subscriptions(id),
  joined_at TEXT NOT NULL,
  UNIQUE (group_id, student_id)
);

CREATE TABLE IF NOT EXISTS tiffin_market_configs (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL UNIQUE,
  campus_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('active','pilot_waitlist','inactive')),
  hostel_cluster_count INTEGER NOT NULL DEFAULT 0,
  waitlist_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tiffin_waitlist (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  email TEXT NOT NULL,
  campus_or_area TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tiffin_providers_status ON tiffin_providers(approval_status);
CREATE INDEX IF NOT EXISTS idx_tiffin_menus_provider ON tiffin_weekly_menus(provider_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_subs_student ON tiffin_subscriptions(student_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_subs_provider ON tiffin_subscriptions(provider_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_meals_sub ON tiffin_subscription_meals(subscription_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_meals_provider_date ON tiffin_subscription_meals(provider_id, service_date);
CREATE INDEX IF NOT EXISTS idx_tiffin_containers_student ON tiffin_containers(student_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_containers_provider ON tiffin_containers(provider_id);
CREATE INDEX IF NOT EXISTS idx_tiffin_reviews_provider ON tiffin_reviews(provider_id);
`;
