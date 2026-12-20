import { type IconProps, X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

type CloseIconProps = Omit<IconProps, "children" | "viewBox">;

/**
 * The light X cropped to its drawn area, so a close control lines up with the
 * edge of its container without padding or negative-margin fixes.
 */
export function CloseIcon({ className, ...props }: CloseIconProps) {
  return (
    <X
      className={cn("size-3", className)}
      {...props}
      // Phosphor's light X runs from about 58 to 198, plus its 12-unit round
      // stroke, inside a 256-unit box.
      viewBox="52 52 152 152"
    />
  );
}

/**
 * The bare icon action: the icon sets the layout size and a transparent
 * pseudo-element keeps a 44px pointer target.
 */
export const iconButtonClass =
  "relative inline-flex h-fit w-fit shrink-0 cursor-pointer items-center justify-center gap-0 rounded-none border-0 bg-transparent p-0 text-foreground transition-colors outline-none before:absolute before:top-1/2 before:left-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 [&>svg]:pointer-events-none [&>svg]:block [&>svg]:shrink-0";
