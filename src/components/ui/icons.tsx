import type { IconProps } from "@phosphor-icons/react";
import {
  ArrowLeftIcon as PhArrowLeft,
  ArrowRightIcon as PhArrowRight,
  ArrowSquareOutIcon as PhArrowSquareOut,
  BuildingsIcon as PhBuildings,
  CaretDownIcon as PhCaretDown,
  CaretLeftIcon as PhCaretLeft,
  CaretRightIcon as PhCaretRight,
  CheckIcon as PhCheck,
  CheckCircleIcon as PhCheckCircle,
  CircleNotchIcon as PhCircleNotch,
  ClockIcon as PhClock,
  CopyIcon as PhCopy,
  CreditCardIcon as PhCreditCard,
  DownloadSimpleIcon as PhDownloadSimple,
  EnvelopeSimpleIcon as PhEnvelopeSimple,
  EyeIcon as PhEye,
  EyeSlashIcon as PhEyeSlash,
  FilePlusIcon as PhFilePlus,
  FileTextIcon as PhFileText,
  GiftIcon as PhGift,
  GlobeIcon as PhGlobe,
  HashIcon as PhHash,
  HeartIcon as PhHeart,
  ImageIcon as PhImage,
  InfoIcon as PhInfo,
  ListIcon as PhList,
  ListPlusIcon as PhListPlus,
  LockIcon as PhLock,
  LockKeyIcon as PhLockKey,
  MagnifyingGlassIcon as PhMagnifyingGlass,
  MapPinIcon as PhMapPin,
  MinusIcon as PhMinus,
  PackageIcon as PhPackage,
  PencilSimpleIcon as PhPencilSimple,
  PhoneIcon as PhPhone,
  PlusIcon as PhPlus,
  ReceiptIcon as PhReceipt,
  ShoppingCartSimpleIcon as PhShoppingCartSimple,
  SignOutIcon as PhSignOut,
  SlidersHorizontalIcon as PhSlidersHorizontal,
  SquaresFourIcon as PhSquaresFour,
  StorefrontIcon as PhStorefront,
  TagIcon as PhTag,
  TrashIcon as PhTrash,
  TruckIcon as PhTruck,
  UserIcon as PhUser,
  WalletIcon as PhWallet,
  WarningIcon as PhWarning,
  WarningCircleIcon as PhWarningCircle,
  XIcon as PhX,
  XCircleIcon as PhXCircle,
} from "@phosphor-icons/react/ssr";
import type { ComponentType } from "react";

/**
 * The storefront's icons: Phosphor in its light weight, a thin line that
 * matches the light type. A component imports an icon by what it means here
 * (`Search`, `Heart`) from this module, never from the library, so the set
 * can change in one place. Works in Server and Client Components: Phosphor's
 * SSR build reads no context. Size an icon with classes such as `size-5`, and
 * pass `weight="fill"` for a filled state such as a saved heart.
 */
export type { IconProps };

/** Any icon from this module, for props that take one. */
export type StorefrontIcon = ComponentType<IconProps>;

function light(Icon: StorefrontIcon, name: string): StorefrontIcon {
  function Light({ weight = "light", ...props }: IconProps) {
    return <Icon aria-hidden="true" size={24} weight={weight} {...props} />;
  }
  Light.displayName = name;
  return Light;
}

export const Loader2 = light(PhCircleNotch, "Loader2");
export const Loader2Icon = light(PhCircleNotch, "Loader2Icon");
export const CircleAlert = light(PhWarningCircle, "CircleAlert");
export const OctagonXIcon = light(PhXCircle, "OctagonXIcon");
export const TriangleAlertIcon = light(PhWarning, "TriangleAlertIcon");
export const Mail = light(PhEnvelopeSimple, "Mail");
export const ChevronDown = light(PhCaretDown, "ChevronDown");
export const ChevronDownIcon = light(PhCaretDown, "ChevronDownIcon");
export const ArrowRight = light(PhArrowRight, "ArrowRight");
export const X = light(PhX, "X");
export const User = light(PhUser, "User");
export const ArrowLeft = light(PhArrowLeft, "ArrowLeft");
export const Trash2 = light(PhTrash, "Trash2");
export const Plus = light(PhPlus, "Plus");
export const Lock = light(PhLock, "Lock");
export const CreditCard = light(PhCreditCard, "CreditCard");
export const ChevronRight = light(PhCaretRight, "ChevronRight");
export const ChevronRightIcon = light(PhCaretRight, "ChevronRightIcon");
export const ChevronLeft = light(PhCaretLeft, "ChevronLeft");
export const Check = light(PhCheck, "Check");
export const CheckIcon = light(PhCheck, "CheckIcon");
export const Tag = light(PhTag, "Tag");
export const ShoppingBag = light(PhShoppingCartSimple, "ShoppingBag");
export const Search = light(PhMagnifyingGlass, "Search");
export const MapPin = light(PhMapPin, "MapPin");
export const LogOut = light(PhSignOut, "LogOut");
export const LockKeyhole = light(PhLockKey, "LockKeyhole");
export const Clock = light(PhClock, "Clock");
export const Building2 = light(PhBuildings, "Building2");
export const Truck = light(PhTruck, "Truck");
export const Store = light(PhStorefront, "Store");
export const SlidersHorizontal = light(
  PhSlidersHorizontal,
  "SlidersHorizontal",
);
export const ReceiptText = light(PhReceipt, "ReceiptText");
export const Phone = light(PhPhone, "Phone");
export const Pencil = light(PhPencilSimple, "Pencil");
export const PackageSearch = light(PhPackage, "PackageSearch");
export const Package = light(PhPackage, "Package");
export const Minus = light(PhMinus, "Minus");
export const LayoutGrid = light(PhSquaresFour, "LayoutGrid");
export const Info = light(PhInfo, "Info");
export const InfoIcon = light(PhInfo, "InfoIcon");
export const ImageIcon = light(PhImage, "ImageIcon");
export const Hash = light(PhHash, "Hash");
export const Gift = light(PhGift, "Gift");
export const FileText = light(PhFileText, "FileText");
export const FilePlus = light(PhFilePlus, "FilePlus");
export const EyeSlash = light(PhEyeSlash, "EyeSlash");
export const EyeOff = light(PhEyeSlash, "EyeOff");
export const Eye = light(PhEye, "Eye");
export const ExternalLink = light(PhArrowSquareOut, "ExternalLink");
export const Download = light(PhDownloadSimple, "Download");
export const ClipboardCopy = light(PhCopy, "ClipboardCopy");
export const CircleCheckBig = light(PhCheckCircle, "CircleCheckBig");
export const CircleCheck = light(PhCheckCircle, "CircleCheck");
export const CircleCheckIcon = light(PhCheckCircle, "CircleCheckIcon");
export const CheckCircle2 = light(PhCheckCircle, "CheckCircle2");
export const ListPlus = light(PhListPlus, "ListPlus");
export const Heart = light(PhHeart, "Heart");
export const Menu = light(PhList, "Menu");
export const Globe = light(PhGlobe, "Globe");
export const Wallet = light(PhWallet, "Wallet");
