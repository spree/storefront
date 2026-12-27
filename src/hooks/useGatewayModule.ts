import { useEffect, useState } from "react";
import type { GatewayModule, PaymentGateway } from "@/lib/payments";

interface GatewayLoad {
  /** The gateway's code, once it is here. */
  module: GatewayModule | null;
  loading: boolean;
  /** The code did not arrive: the shopper is offline, or a deploy replaced it. */
  failed: boolean;
  /** Downloads it again after a failure. */
  retry: () => void;
}

/**
 * Downloads a gateway's code, from the first render that names the gateway.
 * Only ever answers for the gateway it is given now: code that arrives after
 * the shopper moved to another method is not handed out.
 */
export function useGatewayModule(
  gateway: PaymentGateway | undefined,
): GatewayLoad {
  // `module` is null when the download failed.
  const [settled, setSettled] = useState<{
    gateway: PaymentGateway;
    module: GatewayModule | null;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads again
  useEffect(() => {
    if (!gateway) return;
    let current = true;
    gateway.load().then(
      (module) => {
        if (current) setSettled({ gateway, module });
      },
      (error) => {
        if (!current) return;
        console.error(`Payment gateway "${gateway.id}" failed to load`, error);
        setSettled({ gateway, module: null });
      },
    );
    return () => {
      current = false;
      // Coming back to a gateway that failed starts over.
      setSettled((held) => (held?.module ? held : null));
    };
  }, [gateway, attempt]);

  const load = gateway && settled?.gateway === gateway ? settled : null;
  return {
    module: load?.module ?? null,
    loading: gateway !== undefined && load === null,
    failed: load !== null && load.module === null,
    retry: () => setAttempt((count) => count + 1),
  };
}
