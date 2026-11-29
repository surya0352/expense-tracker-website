const { MONGODB_URI, PORT } = require('./src/config');
const { connectDB, disconnectDB } = require('./src/db');
const app = require('./src/app');

async function start() {
  await connectDB(MONGODB_URI);
  console.log(`[khata] Connected to MongoDB`);
  const server = app.listen(PORT, () => {
    console.log(`[khata] Server running at http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[khata] Failed to start server:', err);
  process.exit(1);
});
