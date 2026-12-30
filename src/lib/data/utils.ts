import { SpreeError } from "@spree/sdk";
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
