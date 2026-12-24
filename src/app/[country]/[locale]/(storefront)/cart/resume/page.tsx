"use client";

import type { Cart } from "@spree/sdk";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Summary } from "@/components/checkout/Summary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CircleAlert } from "@/components/ui/icons";
import { useCart } from "@/contexts/CartContext";
import { useStore } from "@/contexts/StoreContext";
import {
  type CartRegion,
  type CheckoutLink,
  cartRegion,
  forgetLink,
  keepLink,
  keptLink,
  regionBasePath,
} from "@/lib/agent-checkout-link";
import { continueAgentCheckout, getAgentCart } from "@/lib/data/agent-checkout";
import { getCart, lookUpCart } from "@/lib/data/cart";
import { whileReplacingCart } from "@/lib/utils/cart-lock";
import { extractBasePath } from "@/lib/utils/path";

type PageState =
  | { step: "loading" }
  | { step: "invalid" }
  | { step: "error" }
  | { step: "ready"; cart: Cart }
  // This browser pressed Continue before and lost the answer.
  | { step: "unfinished"; cartId: string };

const TAKEOVER_KEY_PREFIX = "spree-agent-checkout:";

/**
 * The Idempotency-Key of this browser's takeover of a cart, kept until the
 * takeover succeeds: if its answer is lost, pressing Continue again, or
 * opening the link again, gets the same new token instead of a dead link.
 */
function storedTakeoverKey(cartId: string): string | null {
  try {
    return window.localStorage.getItem(TAKEOVER_KEY_PREFIX + cartId);
  } catch {
    return null;
  }
}

function takeoverKeyFor(cartId: string): string {
  const key = storedTakeoverKey(cartId) ?? crypto.randomUUID();
  try {
    window.localStorage.setItem(TAKEOVER_KEY_PREFIX + cartId, key);
  } catch {
    // Storage is blocked: the key lasts as long as the page.
  }
  return key;
}

function forgetTakeoverKey(cartId: string) {
  try {
    window.localStorage.removeItem(TAKEOVER_KEY_PREFIX + cartId);
  } catch {
    // Nothing was kept.
  }
}

/** Whether continuing would replace items the shopper has in another cart. */
function replacesItems(current: Cart | null, cartId: string): boolean {
  return current !== null && current.id !== cartId && current.items.length > 0;
}

function PageCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <Card>{children}</Card>
    </div>
  );
}

function StatusCard({
  title,
  description,
  children,
}: {
  title?: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <PageCard>
      <CardHeader className="text-center">
        {title && (
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
        )}
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {children}
    </PageCard>
  );
}

/**
 * Opens a cart a shopping agent built, from the checkout link the agent gave
 * the buyer. Opening the page only shows the cart: link previews and mail
 * scanners open links too, and must not use this one up. The cart is taken
 * over, and its token replaced, only when the buyer presses Continue.
 */
export default function ResumeAgentCartPage() {
  const t = useTranslations("agentCheckout");
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    cart: currentCart,
    loading: currentCartLoading,
    refreshCart,
  } = useCart();
  const basePath = extractBasePath(pathname);
  const { countries } = useStore();

  // The link opens under the store's default country, and the agent may have
  // built the cart for another market. Checkout only offers the addresses of
  // the market in its URL, so it opens in the cart's.
  const openCheckout = useCallback(
    (cartId: string, region: CartRegion | null) => {
      const checkoutBase = regionBasePath(region, basePath, countries);
      const path = `${checkoutBase}/checkout/${encodeURIComponent(cartId)}`;
      if (checkoutBase === basePath) router.replace(path);
      // Another country or language is another document, as in the region switcher.
      else window.location.replace(path);
    },
    [basePath, countries, router],
  );
  // Read once: the token is removed from the address bar right after.
  const [link] = useState<CheckoutLink>(() => {
    const id = searchParams.get("id");
    const token = searchParams.get("token");
    return id || token ? { id, token } : keptLink();
  });

  const [state, setState] = useState<PageState>({ step: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const takeoverKey = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!link.id || !link.token) {
      setState({ step: "invalid" });
      return;
    }

    setState({ step: "loading" });
    const lookup = await getAgentCart(link.id, link.token).catch(() => null);
    if (!lookup) {
      setState({ step: "error" });
      return;
    }
    if (!lookup.found) {
      const { reason } = lookup;
      if (reason === "held") {
        forgetLink();
        forgetTakeoverKey(link.id);
        const held = await getCart(link.id).catch(() => null);
        openCheckout(link.id, held && cartRegion(held));
        return;
      }
      // The kept key gets the token that takeover was given, but only on a
      // new press: the shopper may have chosen another cart since.
      if (reason === "invalid" && storedTakeoverKey(link.id)) {
        setState({ step: "unfinished", cartId: link.id });
        return;
      }
      if (reason === "invalid") forgetLink();
      setState({ step: reason });
    } else if (lookup.cart.items.length === 0) {
      setState({ step: "invalid" });
    } else {
      setState({ step: "ready", cart: lookup.cart });
    }
  }, [link, openCheckout]);

  useEffect(() => {
    if (!link.token) return;
    keepLink(link);
    window.history.replaceState(null, "", window.location.pathname);
  }, [link]);

  useEffect(() => {
    load();
  }, [load]);

  const handleContinue = async (cartId: string, token: string) => {
    setError(null);
    setSubmitting(true);

    const result = await whileReplacingCart(async () => {
      // Another tab may have changed the cart since the page showed it.
      const held = await lookUpCart();
      if (!held.success) return null;
      const warned =
        currentCart?.id === held.cart?.id && replacesItems(currentCart, cartId);
      if (replacesItems(held.cart, cartId) && !warned) return "warn" as const;

      takeoverKey.current ??= takeoverKeyFor(cartId);
      return continueAgentCheckout(cartId, token, takeoverKey.current);
    }).catch(() => null);
    if (result === "warn") {
      // Shows the warning, and leaves the decision to another press.
      if (!(await refreshCart()).success) setError(t("genericError"));
      setSubmitting(false);
      return;
    }
    if (result?.success) {
      forgetLink();
      forgetTakeoverKey(cartId);
      openCheckout(result.cartId, result.region);
      return;
    }
    setSubmitting(false);
    if (result?.reason === "invalid") {
      forgetLink();
      forgetTakeoverKey(cartId);
      setState({ step: "invalid" });
      return;
    }
    setError(t("genericError"));
  };

  const continueControls = (cartId: string) => (
    <>
      {replacesItems(currentCart, cartId) && (
        <Alert>
          <CircleAlert />
          <AlertDescription>{t("replacesCart")}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button
        size="lg"
        className="w-full"
        // Wait for the current cart, to warn before replacing it.
        disabled={submitting || currentCartLoading}
        data-agent-confirm={t("continue")}
        onClick={() => handleContinue(cartId, link.token ?? "")}
      >
        {submitting ? t("continuing") : t("continue")}
      </Button>

      <p className="text-sm text-muted-foreground text-center">
        {t("continueHelp")}
      </p>
    </>
  );

  const backToStore = (
    <CardFooter className="justify-center">
      <Link
        href={basePath || "/"}
        className="text-sm text-primary hover:text-primary/70 font-medium"
      >
        {t("backToStore")}
      </Link>
    </CardFooter>
  );

  if (state.step === "loading") {
    return <StatusCard description={t("loading")} />;
  }

  if (state.step === "invalid") {
    return (
      <StatusCard
        title={t("invalidLink")}
        description={t("invalidLinkDescription")}
      >
        {backToStore}
      </StatusCard>
    );
  }

  if (state.step === "error") {
    return (
      <StatusCard
        title={t("loadError")}
        description={t("loadErrorDescription")}
      >
        <CardContent>
          <Button size="lg" className="w-full" onClick={load}>
            {t("retry")}
          </Button>
        </CardContent>
        {backToStore}
      </StatusCard>
    );
  }

  if (state.step === "unfinished") {
    return (
      <StatusCard
        title={t("unfinished")}
        description={t("unfinishedDescription")}
      >
        <CardContent className="space-y-4">
          {continueControls(state.cartId)}
        </CardContent>
        {backToStore}
      </StatusCard>
    );
  }

  const { cart } = state;

  return (
    <PageCard>
      <CardHeader className="text-center">
        <CardTitle>
          <h1>{t("title")}</h1>
        </CardTitle>
        <CardDescription>
          {cart.agent_name
            ? t("startedBy", { agent: cart.agent_name })
            : t("startedByAnAgent")}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Summary cart={cart} />
        {continueControls(cart.id)}
      </CardContent>

      {backToStore}
    </PageCard>
  );
}
