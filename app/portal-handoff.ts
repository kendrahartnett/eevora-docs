export function syntheticPortalUrl(
  configured: string | undefined,
  checklistFirmId: string,
  configuredFirmId: string | undefined,
  checklistClientId: string,
  configuredClientId: string | undefined,
  clientDestinations?: string,
): string | null {
  if (!configuredFirmId || checklistFirmId !== configuredFirmId) return null;
  if (clientDestinations !== undefined) {
    try {
      const destinations: unknown = JSON.parse(clientDestinations);
      if (!destinations || typeof destinations !== "object" || Array.isArray(destinations)) return null;
      const entries = Object.entries(destinations);
      const urls = entries.map(([, value]) => validatedPortalUrl(value));
      if (urls.includes(null) || new Set(urls).size !== urls.length) return null;
      const index = entries.findIndex(([clientId]) => clientId === checklistClientId);
      return urls[index] ?? null;
    } catch {
      return null;
    }
  }
  if (configuredClientId !== undefined && checklistClientId !== configuredClientId) return null;
  return validatedPortalUrl(configured);
}

function validatedPortalUrl(configured: unknown): string | null {
  if (typeof configured !== "string" || !configured) return null;
  try {
    const url = new URL(configured);
    // Use only an explicitly configured, credential-free HTTPS entry point.
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return url.href;
  } catch {
    return null;
  }
}
