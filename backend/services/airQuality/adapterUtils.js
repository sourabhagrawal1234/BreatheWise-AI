/**
 * Normalize upstream HTTP and timeout errors from external air-quality providers.
 */
export function formatProviderHttpError(
  err,
  {
    providerName = 'Provider',
    authMessage,
    notFoundMessage,
    rateLimitMessage,
    timeoutMessage,
    fallbackMessage,
  } = {}
) {
  const status = err?.response?.status;
  if (status === 401 || status === 403) {
    return authMessage || `${providerName} API authentication failed.`;
  }
  if (status === 404) {
    return notFoundMessage || `${providerName} resource not found (404).`;
  }
  if (status === 429) {
    return rateLimitMessage || `${providerName} API rate limit reached (429).`;
  }
  if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
    return timeoutMessage || `${providerName} API request timed out.`;
  }
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallbackMessage ||
    `${providerName} request failed`
  );
}
