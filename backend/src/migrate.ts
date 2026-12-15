import "dotenv/config";
import { closeDatabase, migrateDatabase } from "./database.js";

try {
  await migrateDatabase();
} finally {
  await closeDatabase();
}
