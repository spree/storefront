import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

/**
 * Keeps the `asChild` prop our components took under Radix: the single child
 * becomes the part's element through ui-sdk's `render`, and its children
 * become the part's.
 */
export function asChildProps<Children>(
  asChild: boolean | undefined,
  children: Children,
): { render?: ReactElement; children: Children | ReactNode } {
  if (!asChild || typeof children === "function") return { children };
  const child = Children.only(children as ReactNode);
  if (!isValidElement<{ children?: ReactNode }>(child)) return { children };
  return { render: child, children: child.props.children };
}
