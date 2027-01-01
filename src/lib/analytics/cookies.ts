/**
 * Expires the cookies a vendor's script set, on this host or a parent domain.
 *
 * @returns whether there were any
 */
export async function expireCookies(
  matches: (name: string) => boolean,
): Promise<boolean> {
  const names = document.cookie
    .split("; ")
    .map((cookie) => cookie.split("=", 1)[0])
    .filter((name) => name !== "" && matches(name));
  if (names.length === 0) return false;

  const labels = window.location.hostname.split(".");
  const domains = labels.map((_, index) => labels.slice(index).join("."));
  await Promise.allSettled(
    names.flatMap((name) =>
      [undefined, ...domains].map((domain) => expireCookie(name, domain)),
    ),
  );
  return true;
}

async function expireCookie(
  name: string,
  domain: string | undefined,
): Promise<void> {
  if ("cookieStore" in window && window.cookieStore) {
    await window.cookieStore.delete({
      name,
      path: "/",
      ...(domain && { domain }),
    });
    return;
  }
  const scope = domain ? `; domain=${domain}` : "";
  // biome-ignore lint/suspicious/noDocumentCookie: fallback for browsers without Cookie Store API
  document.cookie = `${name}=; Max-Age=0; path=/${scope}`;
}
