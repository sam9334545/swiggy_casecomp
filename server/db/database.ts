import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema.js';
import { TIFFIN_SCHEMA_SQL } from './tiffinSchema.js';

export type DbInstance = DatabaseSync;

let activeDb: DbInstance | null = null;
let activeDbPath: string | null = null;

/**
 * Safe in-place migration so existing SQLite DBs created before Tiffin Wala
 * accept the new 'tiffin_provider' user role without losing existing records.
 */
function ensureUsersRoleSupportsTiffin(db: DbInstance): void {
  const table = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;
  if (!table?.sql || table.sql.includes('tiffin_provider')) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`
    CREATE TABLE users_new (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'restaurant_partner', 'tiffin_provider', 'operations_admin', 'platform_admin')),
      full_name TEXT NOT NULL,
      restaurant_id TEXT REFERENCES restaurants(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO users_new SELECT id, email, password_hash, role, full_name, restaurant_id, created_at, updated_at FROM users;
    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;
  `);
  db.exec('PRAGMA foreign_keys = ON;');
}

export function openDatabase(dbPath: string): DbInstance {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  ensureUsersRoleSupportsTiffin(db);
  db.exec(TIFFIN_SCHEMA_SQL);
  return db;
}

export function getDb(overridePath?: string): DbInstance {
  if (overridePath && overridePath !== activeDbPath) {
    closeDb();
    activeDb = openDatabase(overridePath);
    activeDbPath = overridePath;
    return activeDb;
  }
  if (!activeDb) {
    const dbPath = overridePath || path.resolve(process.env.DATABASE_PATH || './data/campusbite.db');
    activeDb = openDatabase(dbPath);
    activeDbPath = dbPath;
  }
  return activeDb;
}

export function setDbInstance(db: DbInstance, dbPath = ':memory:'): void {
  activeDb = db;
  activeDbPath = dbPath;
}

export function closeDb(): void {
  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // ignore already closed
    }
    activeDb = null;
    activeDbPath = null;
  }
}

/**
 * Executes a callback inside a BEGIN IMMEDIATE transaction.
 * Guarantees serialized write access for slot capacity checks, skips, and batch creation.
 */
export function runInTransaction<T>(db: DbInstance, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure if connection closed
    }
    throw err;
  }
}

export function resetAllTables(db: DbInstance): void {
  db.exec('PRAGMA foreign_keys = OFF;');
  const tables = [
    'tiffin_waitlist',
    'tiffin_market_configs',
    'tiffin_group_members',
    'tiffin_groups',
    'tiffin_green_rewards',
    'tiffin_container_events',
    'tiffin_containers',
    'tiffin_score_snapshots',
    'tiffin_reviews',
    'tiffin_trial_orders',
    'tiffin_subscription_meals',
    'tiffin_subscriptions',
    'tiffin_weekly_menus',
    'tiffin_provider_service_areas',
    'tiffin_provider_verifications',
    'tiffin_providers',
    'idempotency_keys',
    'integration_events',
    'notifications',
    'status_events',
    'batch_orders',
    'batches',
    'delivery_partners',
    'payments',
    'scheduled_meals',
    'meal_passes',
    'order_items',
    'orders',
    'delivery_slots',
    'menu_items',
    'students',
    'users',
    'restaurants',
    'hostels',
    'campuses',
  ];
  for (const t of tables) {
    db.exec(`DELETE FROM ${t};`);
  }
  db.exec('PRAGMA foreign_keys = ON;');
}
