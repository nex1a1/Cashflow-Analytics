// Imported first by seedMockupDb: imports run before any statement of the importing file,
// so setting this there came too late and config/db had already opened the real database.
process.env.USE_DEMO_DB = 'true';
