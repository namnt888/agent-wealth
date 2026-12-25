import { createHash, timingSafeEqual } from "node:crypto";

export type AuthScope = "read" | "write";

export interface AuthSuccess {
  ok: true;
  scope: AuthScope;
  tokenId: string;
}

export interface AuthFailure {
  ok: false;
  status: 401 | 403;
  code: "UNAUTHORIZED" | "FORBIDDEN";
  message: string;
}

export type AuthResult = AuthSuccess | AuthFailure;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function safeTokenEquals(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1]?.trim();
  return token ? token : null;
}

/**
 * Constant-time scoped Bearer authentication (fail-closed when env tokens are absent).
 * `API_WRITE_TOKEN` grants both `write` and `read` scopes.
 * `API_READ_TOKEN` grants only `read` scope.
 */
export function authenticateRequest(
  request: Request,
  requiredScope: AuthScope,
): AuthResult {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Missing or invalid Authorization Bearer token",
    };
  }

  const writeToken = process.env.API_WRITE_TOKEN?.trim() ?? "";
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
  if (writeToken && safeTokenEquals(token, writeToken)) {
    grantedScope = "write";
  } else if (readToken && safeTokenEquals(token, readToken)) {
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

  if (requiredScope === "write" && grantedScope !== "write") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Write scope required for this endpoint",
    };
  }

  return {
    ok: true,
    scope: grantedScope,
    tokenId: sha256(token).toString("hex").slice(0, 12),
  };
}
