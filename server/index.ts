import { getDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

const db = getDb(env.databasePath);
const seedResult = seedDatabase(db, { reset: false });
console.log(
  `[campusbite] DB ready at ${env.databasePath} (${seedResult.seeded ? 'seeded fresh' : 'existing data'})`
);

const app = createApp({ db, serveStatic: true });
app.listen(env.port, () => {
  console.log(`[campusbite] API server listening on http://localhost:${env.port}`);
  console.log(`[campusbite] Provider mode: demo (Swiggy MCP configured: ${env.swiggyConfigured})`);
});
