export interface KlaviyoOnsite {
  track: (event: string, properties: Record<string, unknown>) => unknown;
  identify: (properties: Record<string, unknown>) => unknown;
}

/** Klaviyo's script or its loader, when the page has one. */
export function onsiteScript(): KlaviyoOnsite | undefined {
  if (typeof window === "undefined") return undefined;
  const onsite = (window as unknown as { klaviyo?: KlaviyoOnsite }).klaviyo;
  return onsite && typeof onsite.track === "function" ? onsite : undefined;
}
