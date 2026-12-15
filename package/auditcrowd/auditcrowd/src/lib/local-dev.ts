import { env } from "./env";

/**
 * Local dev only: why the API key in `.env.development` cannot be used, or null when it can (and
 * always null when deployed). Asked before the ZeroBias client starts: without a valid key the
 * client "redirects to the login", which on localhost is this same page, so it reloads forever.
 */
export async function localDevKeyProblem(): Promise<string | null> {
  if (!env.isLocalDev) return null;
  if (!env.apiKey) {
    return "Local development needs a ZeroBias API key: set NEXT_PUBLIC_API_KEY in .env.development and restart npm run dev. /download works without it.";
  }
  try {
    const r = await fetch("/api/dana/me", { headers: { Authorization: `APIKey ${env.apiKey}` } });
    if (r.ok) return null;
    return `ZeroBias refused the API key in .env.development (HTTP ${r.status}). It must belong to the environment in NEXT_PUBLIC_DEV_API_ORIGIN.`;
  } catch {
    return "Could not reach ZeroBias through NEXT_PUBLIC_DEV_API_ORIGIN.";
  }
}
