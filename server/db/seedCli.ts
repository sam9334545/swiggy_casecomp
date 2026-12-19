import { closeDb, getDb } from './database.js';
import { seedDatabase } from './seed.js';

const reset = process.argv.includes('--reset');
const db = getDb();
const result = seedDatabase(db, { reset });
console.log(
  result.seeded
    ? `[seed] CampusBite database ${reset ? 'reset and ' : ''}seeded for reference date ${result.todayKey} (IST).`
    : `[seed] Database already populated; skipping seed. Run with --reset to wipe and re-seed.`
);
closeDb();
