import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";
import { consentCategories } from "@/lib/analytics/scripts";

/**
 * The way back to the cookie banner, for every footer. Renders nothing in a
 * store that asks for no consent.
 */
export function CookieSettings({ className }: { className?: string }) {
  if (consentCategories().length === 0) return null;
  return <CookieSettingsButton className={className} />;
}
