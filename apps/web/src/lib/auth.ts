import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "aw_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type AuthScope = "read" | "write";

export interface AuthSuccess {
  ok: true;
  scope: AuthScope;
  tokenId: string;
  via?: "bearer" | "cookie";
}

export interface AuthFailure {
  ok: false;
  status: 401 | 403;
  code: "UNAUTHORIZED" | "FORBIDDEN";
  message: string;
}

export type AuthResult = AuthSuccess | AuthFailure;

interface SessionPayload {
  scope: AuthScope;
  tokenId: string;
  exp: number;
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeEquals(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.BRIDGE_API_TOKEN?.trim() ||
    process.env.API_WRITE_TOKEN?.trim() ||
    process.env.API_READ_TOKEN?.trim() ||
    ""
  );
}

function signSessionPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  return token ? token : null;
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const val = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

/**
 * Validate a raw Bearer/API token in constant time (fail-closed when env tokens are absent).
 * `API_WRITE_TOKEN` grants both `write` and `read` scopes.
 * `API_READ_TOKEN` grants only `read` scope.
 */
export function authenticateToken(token: string): AuthResult {
  const trimmed = token.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Missing or invalid API token",
    };
  }

  const writeToken =
    process.env.BRIDGE_API_TOKEN?.trim() ||
    process.env.API_WRITE_TOKEN?.trim() ||
    "";
  const readToken = process.env.API_READ_TOKEN?.trim() ?? "";

  if (!writeToken && !readToken) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "API Bearer tokens are not configured",
    };
  }

  let grantedScope: AuthScope | null = null;
  if (writeToken && safeEquals(trimmed, writeToken)) {
    grantedScope = "write";
  } else if (readToken && safeEquals(trimmed, readToken)) {
    grantedScope = "read";
  }

  if (!grantedScope) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Invalid Bearer token",
    };
  }

  return {
    ok: true,
    scope: grantedScope,
    tokenId: sha256(trimmed).toString("hex").slice(0, 12),
    via: "bearer",
  };
}

/**
 * Create a stateless HMAC-SHA256 signed session cookie value.
 * Throws if no signing secret is configured (fail-closed).
 */
export function createSessionCookieValue(
  scope: AuthScope,
  tokenId: string,
  nowMs = Date.now(),
): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("SESSION_SECRET or API token must be configured");
  }
  const payload: SessionPayload = {
    scope,
    tokenId,
    exp: Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signSessionPayload(encoded, secret);
  return `${encoded}.${sig}`;
}

/**
 * Verify a signed session cookie value using constant-time comparison and expiry check.
 */
export function verifySessionCookieValue(
  raw: string | null | undefined,
  nowMs = Date.now(),
): AuthSuccess | null {
  if (!raw) return null;
  const secret = getSessionSecret();
  if (!secret) return null;

  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!encoded || !sig || sig.includes(".")) return null;

  const expectedSig = signSessionPayload(encoded, secret);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    if (
      (parsed.scope !== "read" && parsed.scope !== "write") ||
      typeof parsed.tokenId !== "string" ||
      !parsed.tokenId ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(nowMs / 1000)) {
      return null;
    }
    return {
      ok: true,
      scope: parsed.scope,
      tokenId: parsed.tokenId,
      via: "cookie",
    };
  } catch {
    return null;
  }
}

export function extractSessionFromRequest(
  request: Request,
): AuthSuccess | null {
  const raw = parseCookieHeader(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME,
  );
  return verifySessionCookieValue(raw);
}

function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0]?.trim().toLowerCase() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function buildSetSessionCookie(value: string, request: Request): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (process.env.NODE_ENV === "production" && isHttpsRequest(request)) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

export function buildClearSessionCookie(request: Request): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (process.env.NODE_ENV === "production" && isHttpsRequest(request)) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

/**
 * Constant-time scoped authentication accepting `Authorization: Bearer` first,
 * then falling back to the signed HttpOnly `aw_session` cookie.
 */
export function authenticateRequest(
  request: Request,
  requiredScope: AuthScope,
): AuthResult {
  const bearer = extractBearerToken(request);
  let resolved: AuthResult | null = null;

  if (bearer) {
    resolved = authenticateToken(bearer);
  } else {
    const cookieAuth = extractSessionFromRequest(request);
    if (cookieAuth) {
      resolved = cookieAuth;
    }
  }

  if (!resolved) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Missing or invalid Authorization Bearer token",
    };
  }

  if (!resolved.ok) {
    return resolved;
  }

  if (requiredScope === "write" && resolved.scope !== "write") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Write scope required for this endpoint",
    };
  }

  return resolved;
}
