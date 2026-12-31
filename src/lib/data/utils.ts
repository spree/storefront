import { type PaginatedResponse, SpreeError } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";

/**
 * Wraps a server action in a try/catch that returns a standardized
 * { success: true, ...data } | { success: false, error, code? } result, with
 * the code Spree gave for its refusal.
 */
export async function actionResult<T extends Record<string, unknown>>(
  fn: () => Promise<T>,
  fallbackMessage: string,
): Promise<
  ({ success: true } & T) | { success: false; error: string; code?: string }
> {
  try {
    const result = await fn();
    return { success: true, ...result };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : fallbackMessage,
      ...(error instanceof SpreeError && { code: error.code }),
    };
  }
}

/**
 * Wraps a server action in a try/catch that returns a fallback value on error.
 */
export async function withFallback<T>(
  fn: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    // Let Next.js signals through: notFound()/redirect(), and the rejection a
    // prerender gives request-time reads (cookies(), uncached fetch()) when it
    // ends. Swallowing those logs a false error and renders the fallback.
    unstable_rethrow(error);
    console.error(error);
    return fallback;
  }
}

/** Every record of a list, however many pages it takes. */
export async function everyPage<T>(
  list: (page: {
    page: number;
    limit: number;
  }) => Promise<PaginatedResponse<T>>,
): Promise<T[]> {
  const limit = 100;
  const first = await list({ page: 1, limit });
  const rest = await Promise.all(
    Array.from({ length: Math.max(first.meta.pages - 1, 0) }, (_, index) =>
      list({ page: index + 2, limit }),
    ),
  );
  return [first, ...rest].flatMap((response) => response.data);
}
