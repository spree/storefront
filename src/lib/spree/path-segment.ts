/**
 * Whether a slug or permalink segment, once decoded, could change the Store
 * API path it is put into. The SDK interpolates slugs unencoded, so such a
 * segment must never reach it:
 * - a dot segment, also written `%2e` (a URL parser reads that as a dot);
 * - a slash, backslash, query or fragment;
 * - a control character, raw or percent-encoded. A URL parser strips tabs
 *   and newlines before it resolves dot segments, so `..` followed by a tab
 *   becomes a parent-directory segment.
 */
export function isUnsafePathSegment(segment: string): boolean {
  return (
    /^(?:\.|%2e){1,2}$/i.test(segment) ||
    /[/\\?#]/.test(segment) ||
    /%(?:[01][0-9a-f]|7f)/i.test(segment) ||
    hasControlCharacter(segment)
  );
}

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}
