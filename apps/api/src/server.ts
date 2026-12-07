import express, { Express } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import "./config/load-env";
import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./middleware/error-handler";
import { apiRouter } from "./routes";
import { requestIdMiddleware } from "./middleware/request-id";
import { errorHandler } from "./middleware/error-handler";
import { InventoryService } from "./services/inventory.service";
import { EmailService } from "./services/email.service";
import { prisma } from "./prisma";
import { assertRuntimeEnvironment } from "./config/runtime-env";

if (!process.env.VITEST && !process.env.NEXT_PHASE) assertRuntimeEnvironment({ requireCors: true });
if (process.env.NODE_ENV !== "test" && !process.env.NEXT_PHASE && require.main === module) {
  console.log(`[Muschio API] mode=${process.env.APP_ENV || process.env.VERCEL_ENV || "local"}; payment=${process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ? "TEST" : process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") ? "LIVE" : "UNCONFIGURED"}; email=${EmailService.deliveryMode()}; jobs=${process.env.ENABLE_BACKGROUND_JOBS === "true" ? "enabled" : "disabled"}; database=shared-configured`);
}

const app: Express = express();
if (process.env.VERCEL) app.set("trust proxy", 1);
const PORT = process.env.PORT || 4000;

// Security & utility middleware
app.use(helmet());

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
  : [
      "http://localhost:3000",
      "http://localhost:5173",
      "https://muschio.luxury",
      "https://muschio.vercel.app",
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, SSR)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use(
  express.json({
    limit: "256kb",
    verify: (req, _res, buffer) => {
      (req as express.Request).rawBody = Buffer.from(buffer);
    },
  }),
);
app.use(requestIdMiddleware);
app.use(morgan("dev"));

// Health checks
app.get("/health/live", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", database: "connected" });
  } catch {
    res.status(503).json({ status: "unready", database: "disconnected" });
  }
});

// Mount versioned API routes
app.use("/api/v1", apiRouter);

app.get("/internal/reconcile-inventory", async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    const expected = Buffer.from(`Bearer ${secret || ""}`);
    const supplied = Buffer.from(req.headers.authorization || "");
    if (
      !secret ||
      secret.length < 32 ||
      expected.length !== supplied.length ||
      !timingSafeEqual(expected, supplied)
    )
      throw new ApiError(
        401,
        "UNAUTHORIZED",
        "Scheduler authorization required",
      );
    res.json(await InventoryService.reconcileExpiredReservations());
  } catch (error) {
    next(error);
  }
});
// Global error handler
app.use(errorHandler);

// Background reconciliation for expired 15-minute inventory reservations
if (process.env.ENABLE_BACKGROUND_JOBS === "true" && process.env.NODE_ENV !== "test" && !process.env.VERCEL && !process.env.NEXT_PHASE && require.main === module)
  setInterval(async () => {
    try {
      const result = await InventoryService.reconcileExpiredReservations();
      if (result.releasedCount > 0) {
        console.log(
          `[Inventory Reconciliation] Released ${result.releasedCount} expired reservations`,
        );
      }
    } catch (err) {
      console.error("[Inventory Reconciliation Error]", err);
    }
  }, 60 * 1000); // Check every 60 seconds

if (process.env.NODE_ENV !== "test" && !process.env.VERCEL && !process.env.NEXT_PHASE && require.main === module) {
  app.listen(PORT, () => {
    console.log(`✨ Muschio Haute Parfumerie API running on port ${PORT}`);
    console.log(`📍 Endpoint: http://localhost:${PORT}/api/v1`);
  });
}

export default app;
export { app };

