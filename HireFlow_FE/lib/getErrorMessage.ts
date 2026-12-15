import axios from "axios";

/**
 * Turns anything thrown in a `catch (err: unknown)` block into a message to show the user.
 * Prefers the backend's `{ message }` from an API error, then a normal Error's message.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return err.response?.data?.message || fallback;
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}
