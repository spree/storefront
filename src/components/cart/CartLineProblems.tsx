import type { Cart } from "@spree/sdk";
import { lineItemProblems } from "@/lib/checkout";

/**
 * Says what keeps a cart line from being ordered. Takes a row of its own in the
 * wrapping flex row that holds the line's stepper.
 */
export function CartLineProblems({
  cart,
  lineItemId,
  ruleShown,
}: {
  cart: Pick<Cart, "requirements">;
  lineItemId: string;
  /** The stepper explains the line's quantity rule itself. */
  ruleShown: boolean;
}) {
  const problems = lineItemProblems(cart, lineItemId, { ruleShown });
  if (problems.length === 0) return null;
  return (
    <div className="order-last basis-full text-sm font-light text-destructive">
      {problems.map((problem) => (
        <p key={problem}>{problem}</p>
      ))}
    </div>
  );
}
