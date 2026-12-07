import dotenv from "dotenv";
import { resolve } from "node:path";

// Production must receive credentials from its hosting environment. Prisma CLI
// continues to read apps/api/.env itself; the running local API uses .env.local.
if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
  dotenv.config({ path: resolve(__dirname, "../../.env.local") });
}
