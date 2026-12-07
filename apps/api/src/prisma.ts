import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

const dbUrl = process.env.DATABASE_URL;
const databaseIntegrationAllowed = !process.env.VITEST || process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";
// Database-backed specs must opt in explicitly; a local shared DATABASE_URL must
// never make the ordinary test command write customer/order data.
export const isDatabaseConfigured = Boolean(dbUrl) && databaseIntegrationAllowed;
const allowPlaceholderForTestOrBuild = Boolean(
  process.env.VITEST || process.env.NEXT_PHASE === "phase-production-build",
);

if (!dbUrl && !allowPlaceholderForTestOrBuild) {
  throw new Error(
    "[SECURITY ERROR] DATABASE_URL environment variable is mandatory but was not found. Prisma cannot initialize without an explicit DATABASE_URL."
  );
}

const effectiveDbUrl =
  (databaseIntegrationAllowed && dbUrl) || "postgresql://vitest:vitest@localhost:5432/muschio_vitest?schema=public";

export const prisma =
  global.prisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: effectiveDbUrl,
      },
    },
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}
