import type { ComponentProps, ComponentType } from "react";
import * as paths from "@/components/ui/icon-paths";

export interface IconProps extends Omit<ComponentProps<"svg">, "fill"> {
  size?: number | string;
  weight?: "light" | "fill";
}

/** Any icon from this module, for props that take one. */
export type StorefrontIcon = ComponentType<IconProps>;

function Glyph({
  light,
  fill,
  size = 24,
  weight = "light",
  ...props
}: IconProps & { light: string; fill: string }) {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      fill="currentColor"
      viewBox="0 0 256 256"
      {...props}
    >
      <path d={weight === "fill" ? fill : light} />
    </svg>
  );
}

/**
 * The storefront's icons: Phosphor in its light weight, a thin line that
 * matches the light type. A component imports an icon by what it means here
 * (`Search`, `Heart`) from this module, never from the library, so the set
 * can change in one place. Works in Server and Client Components. Size an icon
 * with classes such as `size-5`, and pass `weight="fill"` for a filled state
 * such as a saved heart; an icon without one stays light.
 *
 * The paths are copied from Phosphor by `pnpm icons`
 * (`scripts/generate-icons.ts`), where a new icon is added.
 */
function icon(light: string, name: string, fill = light): StorefrontIcon {
  return Object.assign(
    (props: IconProps) => <Glyph light={light} fill={fill} {...props} />,
    { displayName: name },
  );
}

export const Loader2 = /* @__PURE__ */ icon(paths.CircleNotch, "Loader2");
export const Loader2Icon = /* @__PURE__ */ icon(
  paths.CircleNotch,
  "Loader2Icon",
);
export const CircleAlert = /* @__PURE__ */ icon(
  paths.WarningCircle,
  "CircleAlert",
);
export const OctagonXIcon = /* @__PURE__ */ icon(paths.XCircle, "OctagonXIcon");
export const TriangleAlertIcon = /* @__PURE__ */ icon(
  paths.Warning,
  "TriangleAlertIcon",
);
export const Mail = /* @__PURE__ */ icon(paths.EnvelopeSimple, "Mail");
export const ChevronDown = /* @__PURE__ */ icon(paths.CaretDown, "ChevronDown");
export const ChevronDownIcon = /* @__PURE__ */ icon(
  paths.CaretDown,
  "ChevronDownIcon",
);
export const ArrowRight = /* @__PURE__ */ icon(paths.ArrowRight, "ArrowRight");
export const X = /* @__PURE__ */ icon(paths.X, "X");
export const User = /* @__PURE__ */ icon(paths.User, "User");
export const Users = /* @__PURE__ */ icon(paths.Users, "Users");
export const ArrowLeft = /* @__PURE__ */ icon(paths.ArrowLeft, "ArrowLeft");
export const Trash2 = /* @__PURE__ */ icon(paths.Trash, "Trash2");
export const Plus = /* @__PURE__ */ icon(paths.Plus, "Plus");
export const Lock = /* @__PURE__ */ icon(paths.Lock, "Lock");
export const CreditCard = /* @__PURE__ */ icon(paths.CreditCard, "CreditCard");
export const ChevronRight = /* @__PURE__ */ icon(
  paths.CaretRight,
  "ChevronRight",
);
export const ChevronRightIcon = /* @__PURE__ */ icon(
  paths.CaretRight,
  "ChevronRightIcon",
);
export const ChevronLeft = /* @__PURE__ */ icon(paths.CaretLeft, "ChevronLeft");
export const Check = /* @__PURE__ */ icon(paths.Check, "Check");
export const CheckIcon = /* @__PURE__ */ icon(paths.Check, "CheckIcon");
export const Tag = /* @__PURE__ */ icon(paths.Tag, "Tag");
export const ShoppingBag = /* @__PURE__ */ icon(
  paths.ShoppingCartSimple,
  "ShoppingBag",
);
export const Search = /* @__PURE__ */ icon(paths.MagnifyingGlass, "Search");
export const MapPin = /* @__PURE__ */ icon(paths.MapPin, "MapPin");
export const LogOut = /* @__PURE__ */ icon(paths.SignOut, "LogOut");
export const LockKeyhole = /* @__PURE__ */ icon(paths.LockKey, "LockKeyhole");
export const CalendarIcon = /* @__PURE__ */ icon(
  paths.CalendarBlank,
  "CalendarIcon",
);
export const Clock = /* @__PURE__ */ icon(paths.Clock, "Clock");
export const Building2 = /* @__PURE__ */ icon(paths.Buildings, "Building2");
export const Truck = /* @__PURE__ */ icon(paths.Truck, "Truck");
export const Store = /* @__PURE__ */ icon(paths.Storefront, "Store");
export const SlidersHorizontal = /* @__PURE__ */ icon(
  paths.SlidersHorizontal,
  "SlidersHorizontal",
);
export const ReceiptText = /* @__PURE__ */ icon(paths.Receipt, "ReceiptText");
export const Phone = /* @__PURE__ */ icon(paths.Phone, "Phone");
export const Pencil = /* @__PURE__ */ icon(paths.PencilSimple, "Pencil");
export const PackageSearch = /* @__PURE__ */ icon(
  paths.Package,
  "PackageSearch",
);
export const Package = /* @__PURE__ */ icon(paths.Package, "Package");
export const Minus = /* @__PURE__ */ icon(paths.Minus, "Minus");
export const LayoutGrid = /* @__PURE__ */ icon(paths.SquaresFour, "LayoutGrid");
export const Info = /* @__PURE__ */ icon(paths.Info, "Info");
export const InfoIcon = /* @__PURE__ */ icon(paths.Info, "InfoIcon");
export const ImageIcon = /* @__PURE__ */ icon(paths.Image, "ImageIcon");
export const Hash = /* @__PURE__ */ icon(paths.Hash, "Hash");
export const Gift = /* @__PURE__ */ icon(paths.Gift, "Gift");
export const FileText = /* @__PURE__ */ icon(paths.FileText, "FileText");
export const FilePlus = /* @__PURE__ */ icon(paths.FilePlus, "FilePlus");
export const EyeSlash = /* @__PURE__ */ icon(paths.EyeSlash, "EyeSlash");
export const EyeOff = /* @__PURE__ */ icon(paths.EyeSlash, "EyeOff");
export const Eye = /* @__PURE__ */ icon(paths.Eye, "Eye");
export const ExternalLink = /* @__PURE__ */ icon(
  paths.ArrowSquareOut,
  "ExternalLink",
);
export const Download = /* @__PURE__ */ icon(paths.DownloadSimple, "Download");
export const ClipboardCopy = /* @__PURE__ */ icon(paths.Copy, "ClipboardCopy");
export const CircleCheckBig = /* @__PURE__ */ icon(
  paths.CheckCircle,
  "CircleCheckBig",
);
export const CircleCheck = /* @__PURE__ */ icon(
  paths.CheckCircle,
  "CircleCheck",
);
export const CircleCheckIcon = /* @__PURE__ */ icon(
  paths.CheckCircle,
  "CircleCheckIcon",
);
export const CheckCircle2 = /* @__PURE__ */ icon(
  paths.CheckCircle,
  "CheckCircle2",
);
export const ListPlus = /* @__PURE__ */ icon(paths.ListPlus, "ListPlus");
export const Heart = /* @__PURE__ */ icon(
  paths.Heart,
  "Heart",
  paths.HeartFill,
);
export const Menu = /* @__PURE__ */ icon(paths.List, "Menu");
export const Globe = /* @__PURE__ */ icon(paths.Globe, "Globe");
export const Wallet = /* @__PURE__ */ icon(paths.Wallet, "Wallet");
