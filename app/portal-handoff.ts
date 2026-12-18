export function syntheticPortalUrl(
  configured: string | undefined,
  checklistFirmId: string,
  configuredFirmId: string | undefined,
): string | null {
  if (!configured || !configuredFirmId || checklistFirmId !== configuredFirmId) return null;
  try {
    const url = new URL(configured);
    // Use only an explicitly configured, credential-free HTTPS entry point.
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return url.href;
  } catch {
    return null;
  }
}
