export function hostedPreview() {
  return process.env.EEVORA_DEPLOYMENT === "synthetic-preview" && process.env.EEVORA_AUTH_MODE === "auth0";
}

export function previewDatabaseUrl(value: string | undefined, role: string, pooled: boolean) {
  const url = new URL(value ?? "");
  const hostname = url.hostname.split(".")[0];
  if (url.protocol !== "postgresql:" || !url.hostname.endsWith(".neon.tech") ||
    hostname.endsWith("-pooler") !== pooled || url.pathname !== "/eevora_synthetic" ||
    url.username !== role || !url.password || url.searchParams.get("sslmode") !== "verify-full") {
    throw new Error("Invalid synthetic preview database configuration");
  }
  return url.toString();
}

export function syntheticGovernanceEnabled() {
  return hostedPreview() || (process.env.NODE_ENV === "development" && process.env.EEVORA_AUTH_MODE === "demo");
}
