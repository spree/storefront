"use client";

import type { Cart } from "@spree/sdk";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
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
import { ProductImage } from "@/components/ui/product-image";
import { continueAgentCheckout, getAgentCart } from "@/lib/data/agent-checkout";
import { extractBasePath } from "@/lib/utils/path";

type PageState =
  | { step: "loading" }
  | { step: "invalid" }
  | { step: "error" }
  | { step: "ready"; cart: Cart };

function PageCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <Card>{children}</Card>
    </div>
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
  const basePath = extractBasePath(pathname);
  // Read once: the token is removed from the address bar right after.
  const [link] = useState(() => ({
    id: searchParams.get("id"),
    token: searchParams.get("token"),
  }));

  const [state, setState] = useState<PageState>({ step: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!link.id || !link.token) {
      setState({ step: "invalid" });
      return;
    }

    setState({ step: "loading" });
    const lookup = await getAgentCart(link.id, link.token);
    if (!lookup.found) {
      setState({ step: lookup.reason });
    } else if (lookup.cart.items.length === 0) {
      setState({ step: "invalid" });
    } else {
      setState({ step: "ready", cart: lookup.cart });
    }
  }, [link]);

  useEffect(() => {
    if (link.token)
      window.history.replaceState(null, "", window.location.pathname);
  }, [link]);

  useEffect(() => {
    load();
  }, [load]);

  const handleContinue = async () => {
    if (!link.id || !link.token) return;

    setError(null);
    setSubmitting(true);

    try {
      const result = await continueAgentCheckout(link.id, link.token);
      if (result.success) {
        router.replace(
          `${basePath}/checkout/${encodeURIComponent(result.cartId)}`,
        );
        return;
      }
      setError(t("genericError"));
    } catch {
      setError(t("genericError"));
    }
    setSubmitting(false);
  };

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
    return (
      <PageCard>
        <CardHeader className="text-center">
          <CardDescription>{t("loading")}</CardDescription>
        </CardHeader>
      </PageCard>
    );
  }

  if (state.step === "invalid") {
    return (
      <PageCard>
        <CardHeader className="text-center">
          <CardTitle>{t("invalidLink")}</CardTitle>
          <CardDescription>{t("invalidLinkDescription")}</CardDescription>
        </CardHeader>
        {backToStore}
      </PageCard>
    );
  }

  if (state.step === "error") {
    return (
      <PageCard>
        <CardHeader className="text-center">
          <CardTitle>{t("loadError")}</CardTitle>
          <CardDescription>{t("loadErrorDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="lg" className="w-full" onClick={load}>
            {t("retry")}
          </Button>
        </CardContent>
        {backToStore}
      </PageCard>
    );
  }

  const { cart } = state;

  return (
    <PageCard>
      <CardHeader className="text-center">
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>
          {cart.agent_name
            ? t("startedBy", { agent: cart.agent_name })
            : t("startedByAnAgent")}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <ul className="divide-y divide-border">
          {cart.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-muted">
                <ProductImage
                  src={item.thumbnail_url}
                  alt={item.name}
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.name}</p>
                {item.options_text && (
                  <p className="truncate text-xs text-muted-foreground">
                    {item.options_text}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {t("quantity", { count: item.quantity })}
                </p>
              </div>
              {item.display_total && (
                <span className="text-sm font-medium">
                  {item.display_total}
                </span>
              )}
            </li>
          ))}
        </ul>

        {cart.display_total && (
          <div className="flex justify-between text-sm font-medium">
            <span>{t("total")}</span>
            <span>{cart.display_total}</span>
          </div>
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
          disabled={submitting}
          onClick={handleContinue}
        >
          {submitting ? t("continuing") : t("continue")}
        </Button>

        <p className="text-sm text-muted-foreground text-center">
          {t("continueHelp")}
        </p>
      </CardContent>

      {backToStore}
    </PageCard>
  );
}
