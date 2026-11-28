/**
 * Escape regular expression metacharacters from untrusted query strings.
 */
export function escapeRegex(value) {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Construct a case-insensitive (by default) RegExp safely from literal text.
 */
export function buildSafeRegExp(value, { flags = 'i', exact = false } = {}) {
  const escaped = escapeRegex(value);
  return new RegExp(exact ? `^${escaped}$` : escaped, flags);
}
