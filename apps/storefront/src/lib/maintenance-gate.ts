export function bypassMaintenance(pathname: string): boolean {
  return pathname === "/api/maintenance-status" ||
    /^\/(?:en|ar)\/admin(?:\/|$)/.test(pathname) ||
    /^\/admin(?:\/|$)/.test(pathname) ||
    /^\/api\/v1\/admin(?:\/|$)/.test(pathname) ||
    /^\/api\/v1\/webhooks(?:\/|$)/.test(pathname) ||
    /^\/api\/v1\/payments\/(?:webhook|stripe-webhook)$/.test(pathname) ||
    /^\/api\/v1\/internal(?:\/|$)/.test(pathname);
}

export function failClosedInProduction(environment: { app?: string; vercel?: string }): boolean {
  return environment.app === "production" || environment.vercel === "production";
}
