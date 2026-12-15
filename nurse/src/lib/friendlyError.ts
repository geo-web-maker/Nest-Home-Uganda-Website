/** Plain-language text for a failed request, for both Error objects and the API client's plain-object errors. */
export const GENERIC_ERROR = 'Something went wrong. Please try again.';
export const OFFLINE_ERROR = "Can't reach Bloomwell right now. Check your connection and try again.";

const TECHNICAL = /failed to fetch|networkerror|load failed|network request failed|unexpected token|unexpected end of json|is not valid json|<!doctype|<html|aborterror|the operation was aborted|timed? ?out|traceback|internal server error|bad gateway|service unavailable|gateway time-?out|cannot read propert|undefined is not|is not a function|could not reach the api|cors|dns\/tls|\\bat \\w+\\s*\\(/i;

export function looksTechnical(message: string): boolean {
  const text = message.trim();
  return !text || text.length > 220 || /^[{[]/.test(text) || TECHNICAL.test(text);
}

export function friendlyError(error: unknown, fallback: string = GENERIC_ERROR): string {
  const status = error && typeof error === 'object' && 'status' in error ? Number((error as { status: unknown }).status) : null;
  if (status === 0 || status === 408 || status === 502 || status === 503 || status === 504) return OFFLINE_ERROR;
  if (status !== null && status >= 500) return fallback;
  if (status === 429) return 'Too many requests right now. Wait a moment and try again.';
  const text = typeof error === 'string' ? error
    : error && typeof error === 'object' && 'detail' in error && typeof (error as { detail: unknown }).detail === 'string' ? (error as { detail: string }).detail
    : error instanceof Error ? error.message : '';
  if (error instanceof TypeError || (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError'))) return OFFLINE_ERROR;
  return text && !looksTechnical(text) ? text : fallback;
}
