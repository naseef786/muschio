import { z } from "zod/v3";

export const MaintenanceModeInputSchema = z.object({
  enabled: z.boolean(),
}).strict();

export type MaintenanceModeInput = z.infer<typeof MaintenanceModeInputSchema>;

export const MaintenanceStatusSchema = z.object({
  enabled: z.boolean(),
  manualEnabled: z.boolean(),
  reason: z.enum(["manual", "database_unavailable", "catalog_empty"]).nullable(),
});

export type MaintenanceStatus = z.infer<typeof MaintenanceStatusSchema>;
