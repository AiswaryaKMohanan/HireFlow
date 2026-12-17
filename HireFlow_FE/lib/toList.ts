/**
 * Pulls a list out of an API response. The API may return the list directly
 * in `data` or nested under a key (e.g. `data.jobs`), so accept both shapes
 * and always return an array.
 */
export function toList<T>(response: unknown, key: string): T[] {
  const res = response as Record<string, unknown> | undefined;
  const data = res?.data as Record<string, unknown> | unknown[] | undefined;

  const list =
    (data && !Array.isArray(data) ? data[key] : undefined) ??
    data ??
    res?.[key] ??
    [];

  return Array.isArray(list) ? (list as T[]) : [];
}
