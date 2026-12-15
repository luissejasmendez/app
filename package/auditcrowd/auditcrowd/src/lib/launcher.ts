/**
 * The AuditCrowd Launcher, as this app offers it: where its latest build is described, and the
 * browser half of its sign-in (docs/launcher.md).
 *
 * Pure: no React, no browser globals, so it is unit-tested (launcher.test.ts).
 */

/**
 * The launcher's hosted manifest (`launcher.json` in auditcrowd/-Launcher-files): version, file,
 * size, hashes, signer, and AuditCrowd Setup when the release has it. Read when the page opens,
 * so a newly published launcher is offered without deploying this app again.
 */
export const MANIFEST_URL =
  process.env.NEXT_PUBLIC_LAUNCHER_MANIFEST_URL ||
  "https://raw.githubusercontent.com/auditcrowd/-Launcher-files/main/launcher.json";

/** Where the releases are listed, for when the manifest cannot be read. */
export const RELEASES_URL = "https://github.com/auditcrowd/-Launcher-files/releases/latest";

/** Opens the installed launcher, which then signs in through this app (/launcher/connect). */
export const LAUNCHER_CONNECT_URL = "auditcrowd://connect";

/** Routes that open without a ZeroBias session: anyone can get the launcher. */
export const PUBLIC_ROUTES = ["/download"];

export interface Setup {
  file: string;
  url: string;
  size: number;
  sha256: string;
  thumbprint?: string | null;
}

export interface Manifest {
  product?: string;
  version: string;
  platform?: string;
  file: string;
  url: string;
  size: number;
  sha512?: string;
  sha256?: string;
  /** false: unsigned; "self-signed": the temporary certificate; "ca": a trusted certificate. */
  signed?: false | "self-signed" | "ca" | boolean;
  signer?: string | null;
  thumbprint?: string | null;
  certificateUrl?: string | null;
  release?: string;
  published?: string;
  /** AuditCrowd Setup: the launcher and WAIDE's node in one installer, when the release has it. */
  setup?: Setup | null;
}

const HTTPS = /^https:\/\//;
const SHA256 = /^[0-9a-f]{64}$/i;

/** The manifest when it names an https download; null for anything else. */
export function readManifest(body: unknown): Manifest | null {
  if (!body || typeof body !== "object") return null;
  const m = body as Record<string, unknown>;
  if (typeof m.version !== "string" || !m.version) return null;
  if (typeof m.file !== "string" || typeof m.url !== "string" || !HTTPS.test(m.url)) return null;
  if (typeof m.size !== "number" || m.size <= 0) return null;
  return { ...(m as unknown as Manifest), setup: readSetup(m.setup) };
}

/** AuditCrowd Setup, when the manifest describes it completely. */
export function readSetup(x: unknown): Setup | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  return typeof s.file === "string" && typeof s.url === "string" && HTTPS.test(s.url) &&
    typeof s.size === "number" && s.size > 0 && typeof s.sha256 === "string" && SHA256.test(s.sha256)
    ? (s as unknown as Setup)
    : null;
}

export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${Math.round(bytes / (1024 * 1024))} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** True for a route that needs no session (trailing slash or not). */
export function isPublicRoute(pathname: string | null | undefined): boolean {
  const p = (pathname || "/").replace(/\/+$/, "") || "/";
  return PUBLIC_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
}

// ── the browser half of the launcher's sign-in ────────────────────────────────────────

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const STATE = /^[A-Za-z0-9_-]{16,128}$/;
const DEVICE = /^[\w .'()-]{1,60}$/;

export interface ConnectParams {
  /** The launcher's PKCE challenge (S256). */
  challenge: string;
  /** The launcher's state, handed back unchanged. */
  state: string;
  /** The computer's name, shown here and given to the key. */
  device: string;
  /** The launcher's loopback port (RFC 8252), or null to go back through auditcrowd://. */
  port: number | null;
}

/** What the launcher put in /launcher/connect?c&s&d&p; null when it is not a launcher's link. */
export function readConnectParams(search: string): ConnectParams | null {
  const q = new URLSearchParams(search);
  const challenge = q.get("c") ?? "";
  const state = q.get("s") ?? "";
  if (!CHALLENGE.test(challenge) || !STATE.test(state)) return null;
  const d = (q.get("d") ?? "").slice(0, 60);
  const rawPort = q.get("p");
  const port = rawPort && /^\d{4,5}$/.test(rawPort) && +rawPort >= 1024 && +rawPort <= 65535 ? +rawPort : null;
  return { challenge, state, device: DEVICE.test(d) ? d : "Windows PC", port };
}

/**
 * Where the one-time code goes back to the launcher: its loopback listener on this computer, or
 * the auditcrowd:// link. Never any other host, and never a credential: the code is useless
 * without the verifier, which stays in the launcher.
 */
export function callbackUrl(p: ConnectParams, code: string): string {
  const query = `code=${encodeURIComponent(code)}&s=${encodeURIComponent(p.state)}`;
  return p.port ? `http://127.0.0.1:${p.port}/callback?${query}` : `auditcrowd://callback?${query}`;
}

/** What a refused POST /launcher/handoff means to the person. */
export function handoffError(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail) return detail;
  if (status === 401) return "ZeroBias did not accept this session. Sign in again.";
  return `AuditCrowd answered ${status}.`;
}
