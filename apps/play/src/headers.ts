export interface SecurityHeaderOptions {
  /** Origin of the main APOLLO app: the only site allowed to frame a game. */
  appOrigin: string;
  /** Send COOP/COEP so the game can use SharedArrayBuffer (threaded Unity/Godot builds). */
  crossOriginIsolated: boolean;
}

/**
 * Sandbox applied to every game document. It is repeated here (as a CSP directive) so the same
 * restrictions hold even when someone opens the game URL directly instead of through the player.
 * allow-same-origin is safe only because this origin is the isolated per-game play domain.
 */
export const GAME_SANDBOX = "allow-scripts allow-pointer-lock allow-same-origin";

export function contentSecurityPolicy(appOrigin: string): string {
  return [
    // No network access beyond the game's own origin.
    "default-src 'self' data: blob:",
    // Single-file and engine builds rely on inline scripts, eval and WASM compilation.
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    `frame-ancestors ${appOrigin}`,
    `sandbox ${GAME_SANDBOX}`,
  ].join("; ");
}

/** Headers sent with every response from the play domain, including errors. */
export function securityHeaders(opts: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": contentSecurityPolicy(opts.appOrigin),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=()",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Robots-Tag": "noindex",
  };
  if (opts.crossOriginIsolated) {
    headers["Cross-Origin-Opener-Policy"] = "same-origin";
    headers["Cross-Origin-Embedder-Policy"] = "require-corp";
    // Lets the (also isolated) player page embed this document.
    headers["Cross-Origin-Resource-Policy"] = "cross-origin";
  }
  return headers;
}
