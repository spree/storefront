import {
  AmericanExpress,
  DinersClub,
  Discover,
  Generic,
  JCB,
  Maestro,
  Mastercard,
  UnionPay,
  Visa,
} from "react-svg-credit-card-payment-icons/icons/flat-rounded";
import type { CardIconType } from "@/lib/utils/credit-card";

const ICONS = {
  AmericanExpress,
  DinersClub,
  Discover,
  Generic,
  JCB,
  Maestro,
  Mastercard,
  UnionPay,
  Visa,
} satisfies Record<CardIconType, unknown>;

/** The drawings behind `CardBrandIcon`, which loads them. */
export function CardBrandDrawing({ type }: { type: CardIconType }) {
  const Icon = ICONS[type];
  return <Icon width="100%" height="100%" />;
}
