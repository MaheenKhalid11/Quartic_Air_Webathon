import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

async function main() {
  await connectDb();
  const app = createApp();
  app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}/api`));
}

main().catch((err) => {
  console.error('Failed to start API:', err.message);
  process.exit(1);
});
