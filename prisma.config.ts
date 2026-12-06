import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Client generation does not require a database (for npm ci/build). Migrations do.
  datasource: { url: process.env.DATABASE_URL },
});
