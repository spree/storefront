import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@/components/ui/icons";

interface IndexPaginationProps {
  page: number;
  pages: number;
  href: (page: number) => string;
  label: string;
  previousLabel: string;
  nextLabel: string;
  pageLabel: string;
  /** e.g. "12 collections", shown above the controls. */
  rangeLabel?: string;
}

const CONTROL_CLASS_NAME =
  "inline-flex size-12 items-center justify-center rounded-md border border-foreground text-foreground transition-colors motion-reduce:transition-none hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-2";

/**
 * Page-by-page navigation for the collection and seller directories: the
 * range label, then arrow links around "Page X of Y".
 */
export function IndexPagination({
  page,
  pages,
  href,
  label,
  previousLabel,
  nextLabel,
  pageLabel,
  rangeLabel,
}: IndexPaginationProps): React.JSX.Element {
  return (
    <footer className="space-y-6 pt-8 pb-8">
      {rangeLabel && (
        <p className="text-center text-sm text-muted-foreground">
          {rangeLabel}
        </p>
      )}
      {pages > 1 && (
        <nav
          aria-label={label}
          className="flex items-center justify-center gap-3"
        >
          {page > 1 ? (
            <Link
              href={href(page - 1)}
              aria-label={previousLabel}
              rel="prev"
              className={CONTROL_CLASS_NAME}
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Link>
          ) : (
            <span
              aria-hidden="true"
              className={`${CONTROL_CLASS_NAME} cursor-not-allowed opacity-35`}
            >
              <ArrowLeft className="size-5" />
            </span>
          )}
          <span className="min-w-16 text-center text-sm text-muted-foreground">
            {pageLabel}
          </span>
          {page < pages ? (
            <Link
              href={href(page + 1)}
              aria-label={nextLabel}
              rel="next"
              className={CONTROL_CLASS_NAME}
            >
              <ArrowRight aria-hidden="true" className="size-5" />
            </Link>
          ) : (
            <span
              aria-hidden="true"
              className={`${CONTROL_CLASS_NAME} cursor-not-allowed opacity-35`}
            >
              <ArrowRight className="size-5" />
            </span>
          )}
        </nav>
      )}
    </footer>
  );
}
