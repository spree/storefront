"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import type { StorefrontIcon } from "@/components/ui/icons";
import { ImageIcon } from "@/components/ui/icons";

type ProductImageProps = Omit<ImageProps, "src"> & {
  src: string | null | undefined;
  iconClassName?: string;
  icon?: StorefrontIcon;
  /**
   * Text shown in place of a missing image, as the catalog cards do. Without
   * it the fallback is the icon.
   */
  fallbackLabel?: string;
};

export function ProductImage({
  src,
  iconClassName = "w-8 h-8",
  icon: Icon = ImageIcon,
  fallbackLabel,
  onError,
  fetchPriority,
  ...rest
}: ProductImageProps): React.JSX.Element {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    if (fallbackLabel) {
      return (
        <div className="absolute inset-0 flex items-center justify-center bg-muted px-2 text-center">
          <span className="text-sm font-light text-muted-foreground">
            {fallbackLabel}
          </span>
        </div>
      );
    }

    return (
      <div className="absolute inset-0 flex items-center justify-center bg-muted text-muted-foreground/40">
        <Icon aria-hidden="true" className={iconClassName} />
      </div>
    );
  }

  return (
    <Image
      src={src}
      onError={(e) => {
        setHasError(true);
        onError?.(e);
      }}
      fetchPriority={fetchPriority}
      loading={fetchPriority === "high" ? "eager" : undefined}
      {...rest}
    />
  );
}
