import { describe, expect, it } from "vitest";
import {
  callbackUrl, formatSize, handoffError, isPublicRoute, readConnectParams, readManifest, readSetup,
} from "./launcher";

const C = "a".repeat(43);
const S = "state_0123456789abcdef";
const SHA = "0".repeat(64);

describe("readConnectParams", () => {
  it("reads the launcher's link", () => {
    expect(readConnectParams(`?c=${C}&s=${S}&d=LUIS-PC&p=51234`))
      .toEqual({ challenge: C, state: S, device: "LUIS-PC", port: 51234 });
  });

  it("refuses a link without a valid challenge or state", () => {
    expect(readConnectParams(`?c=short&s=${S}`)).toBeNull();
    expect(readConnectParams(`?c=${C}&s=bad state`)).toBeNull();
    expect(readConnectParams("")).toBeNull();
  });

  it("drops a port that is not a user port, and an odd device name", () => {
    expect(readConnectParams(`?c=${C}&s=${S}&p=80`)?.port).toBeNull();
    expect(readConnectParams(`?c=${C}&s=${S}&p=99999`)?.port).toBeNull();
    expect(readConnectParams(`?c=${C}&s=${S}&d=<script>`)?.device).toBe("Windows PC");
  });
});

describe("callbackUrl", () => {
  const p = { challenge: C, state: S, device: "PC", port: 51234 };

  it("goes to the loopback listener only", () => {
    expect(callbackUrl(p, "code-1")).toBe(`http://127.0.0.1:51234/callback?code=code-1&s=${S}`);
  });

  it("falls back to the auditcrowd:// link", () => {
    expect(callbackUrl({ ...p, port: null }, "code-1")).toBe(`auditcrowd://callback?code=code-1&s=${S}`);
  });
});

describe("readManifest", () => {
  const m = { version: "0.5.0", file: "AuditCrowd-Launcher-Setup-0.5.0.exe", url: "https://github.com/x/y.exe", size: 100 };

  it("accepts an https download", () => {
    expect(readManifest(m)?.version).toBe("0.5.0");
  });

  it("refuses anything but https, and an incomplete one", () => {
    expect(readManifest({ ...m, url: "http://x/y.exe" })).toBeNull();
    expect(readManifest({ ...m, url: "javascript:alert(1)" })).toBeNull();
    expect(readManifest({ ...m, size: 0 })).toBeNull();
    expect(readManifest(null)).toBeNull();
  });

  it("keeps Setup only when it is complete", () => {
    const setup = { file: "AuditCrowd-Setup.exe", url: "https://github.com/x/s.exe", size: 5, sha256: SHA };
    expect(readManifest({ ...m, setup })?.setup).toEqual(setup);
    expect(readSetup({ ...setup, sha256: "nope" })).toBeNull();
    expect(readManifest({ ...m, setup: { ...setup, url: "http://x" } })?.setup).toBeNull();
  });
});

describe("isPublicRoute", () => {
  it("opens /download without a session, and nothing else", () => {
    expect(isPublicRoute("/download")).toBe(true);
    expect(isPublicRoute("/download/")).toBe(true);
    expect(isPublicRoute("/")).toBe(false);
    expect(isPublicRoute("/launcher/connect")).toBe(false);
    expect(isPublicRoute("/downloads-evil")).toBe(false);
  });
});

describe("formatSize and handoffError", () => {
  it("formats sizes", () => {
    expect(formatSize(113_303_141)).toBe("108 MB");
    expect(formatSize(2048)).toBe("2 KB");
  });

  it("explains a refusal", () => {
    expect(handoffError(400, { detail: "Pick your ZeroBias org first (dana-org-id)." })).toMatch(/org/);
    expect(handoffError(401, {})).toMatch(/Sign in again/);
    expect(handoffError(502, null)).toBe("AuditCrowd answered 502.");
  });
});
