-- Additive migration: add optional delivery agent details and out-for-delivery timestamp to Shipment
ALTER TABLE "Shipment"
  ADD COLUMN IF NOT EXISTS "outForDeliveryAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deliveryAgentName" TEXT,
  ADD COLUMN IF NOT EXISTS "deliveryAgentPhone" TEXT,
  ADD COLUMN IF NOT EXISTS "deliveryAgentVehicle" TEXT,
  ADD COLUMN IF NOT EXISTS "deliveryWindow" TEXT;
