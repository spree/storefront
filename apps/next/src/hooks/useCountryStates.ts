import type { CountryCode, State } from "@spree/sdk";
import { useEffect, useState, useTransition } from "react";
import { toCountryCode } from "@/lib/codes";

/**
 * Fetches states for the country picked in an address form, with cleanup on
 * unmount/change. The form holds the raw select value, so anything that is
 * not a country code (an empty selection) fetches nothing.
 * Returns [states, loading].
 */
export function useCountryStates(
  countryIso: string,
  fetchStates: (countryIso: CountryCode) => Promise<State[]>,
  enabled = true,
): [State[], boolean] {
  const [states, setStates] = useState<State[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const code = toCountryCode(countryIso);
    if (!enabled || !code) {
      setStates([]);
      return;
    }

    let cancelled = false;

    startTransition(() => {
      fetchStates(code)
        .then((result) => {
          if (!cancelled) setStates(result);
        })
        .catch(() => {
          if (!cancelled) setStates([]);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [countryIso, fetchStates, enabled]);

  return [states, isPending];
}
