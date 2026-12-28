"use client";

import { type ComponentType, Fragment, useEffect } from "react";
import { beforeScript, watchConsent } from "./enforce";
import { GtmScript } from "./gtm/GtmScript";
import { KlaviyoScript } from "./klaviyo/KlaviyoScript";
import { providers } from "./providers";
import type { ProviderScriptProps } from "./types";
import { useConsent } from "./use-consent";

/** The script of each provider that has one, by provider id. */
const SCRIPTS: Record<string, ComponentType<ProviderScriptProps>> = {
  gtm: GtmScript,
  klaviyo: KlaviyoScript,
};

function BeforeScript({ id }: { id: string }) {
  useEffect(() => beforeScript(id), [id]);
  return null;
}

/**
 * Renders a provider's script once the shopper allows its category. The server
 * renders nothing, so the HTML has no tag, preload or preconnect for a vendor.
 */
export function ConsentGate({
  accounts,
}: {
  accounts: Record<string, string>;
}) {
  const consent = useConsent();
  useEffect(watchConsent, []);

  return providers.map(({ id, consent: category }) => {
    const Script = SCRIPTS[id];
    if (!Script || !accounts[id] || !consent?.[category]) return null;
    return (
      <Fragment key={id}>
        {/* First: effects run in order, and the script loads in its own. */}
        <BeforeScript id={id} />
        <Script accountId={accounts[id]} />
      </Fragment>
    );
  });
}
