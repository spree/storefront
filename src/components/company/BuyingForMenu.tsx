"use client";

import dynamic from "next/dynamic";

/**
 * Loads the choice only where it is rendered. The layout's bundle, which every
 * visitor downloads, holds no more than this.
 */
export const BuyingForMenu = dynamic(() =>
  import("@/components/company/BuyingForPicker").then((mod) => ({
    default: mod.BuyingForPicker,
  })),
);
