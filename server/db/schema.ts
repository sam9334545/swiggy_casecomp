export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS campuses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  city TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hostels (
  id TEXT PRIMARY KEY,
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT NOT NULL,
  delivery_instructions TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'demo' CHECK (provider IN ('swiggy', 'demo')),
  provider_restaurant_id TEXT,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  description TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  prep_time_minutes INTEGER NOT NULL DEFAULT 20,
  rating REAL NOT NULL DEFAULT 4.2,
  campus_service_area TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  accepting_orders INTEGER NOT NULL DEFAULT 1,
  image_accent TEXT NOT NULL DEFAULT '#EA580C',
  data_source TEXT NOT NULL DEFAULT 'demo' CHECK (data_source IN ('swiggy', 'demo', 'partner', 'illustrative')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'restaurant_partner', 'tiffin_provider', 'operations_admin', 'platform_admin')),
  full_name TEXT NOT NULL,
  restaurant_id TEXT REFERENCES restaurants(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  dietary_preferences_json TEXT NOT NULL DEFAULT '[]',
  spice_preference TEXT NOT NULL DEFAULT 'medium' CHECK (spice_preference IN ('mild', 'medium', 'spicy')),
  allergies TEXT NOT NULL DEFAULT '',
  onboarding_completed INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  provider_item_id TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  category TEXT NOT NULL,
  dietary_tags_json TEXT NOT NULL DEFAULT '[]',
  meal_period_tags_json TEXT NOT NULL DEFAULT '["lunch","dinner"]',
  is_available INTEGER NOT NULL DEFAULT 1,
  is_pass_eligible INTEGER NOT NULL DEFAULT 0,
  availability_checked_at TEXT,
  source TEXT NOT NULL DEFAULT 'demo' CHECK (source IN ('swiggy', 'demo', 'partner')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS delivery_slots (
  id TEXT PRIMARY KEY,
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  service_date TEXT NOT NULL,
  meal_period TEXT NOT NULL CHECK (meal_period IN ('lunch', 'dinner')),
  label TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  reserved_count INTEGER NOT NULL DEFAULT 0 CHECK (reserved_count >= 0 AND reserved_count <= capacity),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'closed', 'cancelled')),
  provenance TEXT NOT NULL DEFAULT 'demo' CHECK (provenance IN ('live', 'demo', 'confirmed', 'forecast', 'illustrative', 'simulated')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (hostel_id, service_date, label)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  booking_ref TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  delivery_slot_id TEXT NOT NULL REFERENCES delivery_slots(id),
  order_type TEXT NOT NULL CHECK (order_type IN ('campus_slot', 'meal_pass_redemption', 'regular_demo')),
  source TEXT NOT NULL DEFAULT 'demo' CHECK (source IN ('swiggy', 'demo', 'partner', 'illustrative')),
  provider_order_id TEXT,
  status TEXT NOT NULL CHECK (status IN (
    'draft', 'booked', 'awaiting_restaurant', 'accepted', 'rejected',
    'preparing', 'ready_for_pickup', 'picked_up', 'delivered', 'cancelled', 'provider_failed'
  )),
  rejection_reason TEXT,
  subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor >= 0),
  taxes_minor INTEGER NOT NULL CHECK (taxes_minor >= 0),
  delivery_fee_minor INTEGER NOT NULL CHECK (delivery_fee_minor >= 0),
  discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  scheduled_for TEXT NOT NULL,
  release_at TEXT,
  special_instructions TEXT,
  is_simulated_release INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
  item_name_snapshot TEXT NOT NULL,
  unit_price_minor_snapshot INTEGER NOT NULL CHECK (unit_price_minor_snapshot >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  item_total_minor INTEGER NOT NULL CHECK (item_total_minor >= 0),
  customizations_snapshot_json TEXT
);

CREATE TABLE IF NOT EXISTS meal_passes (
  id TEXT PRIMARY KEY,
  pass_code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(id),
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  plan_days INTEGER NOT NULL CHECK (plan_days IN (5, 7)),
  meal_selection TEXT NOT NULL CHECK (meal_selection IN ('lunch', 'dinner', 'both')),
  default_menu_item_lunch_id TEXT REFERENCES menu_items(id),
  default_menu_item_dinner_id TEXT REFERENCES menu_items(id),
  preferred_lunch_window TEXT,
  preferred_dinner_window TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_payment', 'active', 'paused', 'expired', 'cancelled', 'refunded')),
  total_entitlements INTEGER NOT NULL CHECK (total_entitlements > 0),
  remaining_entitlements INTEGER NOT NULL CHECK (remaining_entitlements >= 0 AND remaining_entitlements <= total_entitlements),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  terms_version TEXT NOT NULL,
  is_demo_payment INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scheduled_meals (
  id TEXT PRIMARY KEY,
  meal_pass_id TEXT NOT NULL REFERENCES meal_passes(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
  meal_name_snapshot TEXT NOT NULL,
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  delivery_slot_id TEXT NOT NULL REFERENCES delivery_slots(id),
  service_date TEXT NOT NULL,
  meal_period TEXT NOT NULL CHECK (meal_period IN ('lunch', 'dinner')),
  status TEXT NOT NULL CHECK (status IN (
    'scheduled', 'skipped', 'reschedule_requested', 'rescheduled',
    'released_to_order', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled'
  )),
  cutoff_at TEXT NOT NULL,
  linked_order_id TEXT REFERENCES orders(id),
  skip_reason TEXT,
  rescheduled_from_date TEXT,
  rescheduled_from_slot_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  order_id TEXT REFERENCES orders(id),
  meal_pass_id TEXT REFERENCES meal_passes(id),
  provider TEXT NOT NULL DEFAULT 'demo_payments',
  provider_payment_id TEXT,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL CHECK (status IN ('created', 'pending', 'succeeded', 'failed', 'refunded')),
  is_simulated INTEGER NOT NULL DEFAULT 1,
  failure_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS delivery_partners (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL DEFAULT 'EV Scooter',
  provider TEXT NOT NULL DEFAULT 'demo' CHECK (provider IN ('demo', 'approved_provider')),
  provider_partner_id TEXT,
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'assigned', 'offline')),
  max_batch_capacity INTEGER NOT NULL DEFAULT 6,
  is_simulated INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  batch_code TEXT NOT NULL UNIQUE,
  campus_id TEXT NOT NULL REFERENCES campuses(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  hostel_id TEXT NOT NULL REFERENCES hostels(id),
  delivery_slot_id TEXT NOT NULL REFERENCES delivery_slots(id),
  status TEXT NOT NULL CHECK (status IN ('created', 'pickup_pending', 'picked_up', 'in_transit', 'delivered', 'cancelled')),
  assigned_delivery_partner_id TEXT REFERENCES delivery_partners(id),
  planned_order_count INTEGER NOT NULL CHECK (planned_order_count > 0),
  compatibility_notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL REFERENCES users(id),
  is_simulated INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batch_orders (
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  sequence_number INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (batch_id, order_id),
  UNIQUE (order_id)
);

CREATE TABLE IF NOT EXISTS status_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('order', 'meal_pass', 'scheduled_meal', 'batch', 'payment')),
  entity_id TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT NOT NULL,
  reason TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('reminder', 'booking', 'meal_pass', 'operations', 'exception')),
  is_simulated INTEGER NOT NULL DEFAULT 1,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integration_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  idempotency_key TEXT,
  request_summary_json TEXT,
  response_summary_json TEXT,
  status TEXT NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT NOT NULL,
  scope TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_reference TEXT NOT NULL,
  response_status INTEGER NOT NULL DEFAULT 200,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (key, scope)
);

CREATE INDEX IF NOT EXISTS idx_hostels_campus ON hostels(campus_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_delivery_slots_lookup ON delivery_slots(campus_id, hostel_id, service_date, meal_period);
CREATE INDEX IF NOT EXISTS idx_orders_student ON orders(student_id);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant ON orders(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_orders_slot_hostel ON orders(delivery_slot_id, hostel_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_meal_passes_student ON meal_passes(student_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_meals_pass ON scheduled_meals(meal_pass_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_meals_restaurant ON scheduled_meals(restaurant_id, service_date);
CREATE INDEX IF NOT EXISTS idx_scheduled_meals_slot ON scheduled_meals(delivery_slot_id);
CREATE INDEX IF NOT EXISTS idx_batches_campus ON batches(campus_id, status);
CREATE INDEX IF NOT EXISTS idx_status_events_entity ON status_events(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
`;
