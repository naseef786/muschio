import { assertRuntimeEnvironment } from "../../api/src/config/runtime-env";

export async function register() {
  // Next invokes instrumentation in build and server runtimes. Only validate
  // actual Node startup; build-time secret placeholders are handled separately.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    assertRuntimeEnvironment();
  }
}
