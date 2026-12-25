import { DomainError } from "@agent-wealth/domain";
import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { type AuthScope, type AuthSuccess, authenticateRequest } from "./auth";
import {
  DbUnconfiguredError,
  getServerContext,
  type ServerContext,
} from "./db";
import {
  applyRateLimitHeaders,
  checkRateLimit,
  getClientIdentifier,
  type RateLimitBucket,
} from "./rateLimit";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: string,
    status: number,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function resolveRequestId(request: Request): string {
  return request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
}

function buildSecurityHeaders(requestId: string, extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set("x-request-id", requestId);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Cache-Control", "no-store");
  return headers;
}

export function jsonOk<T>(
  data: T,
  options: { requestId: string; status?: number; headers?: HeadersInit },
): NextResponse {
  const headers = buildSecurityHeaders(options.requestId, options.headers);
  return NextResponse.json(
    { ok: true, requestId: options.requestId, data },
    { status: options.status ?? 200, headers },
  );
}

export function jsonError(
  code: string,
  message: string,
  options: {
    requestId: string;
    status: number;
    details?: unknown;
    headers?: HeadersInit;
  },
): NextResponse {
  const headers = buildSecurityHeaders(options.requestId, options.headers);
  const error: { code: string; message: string; details?: unknown } = {
    code,
    message,
  };
  if (options.details !== undefined) {
    error.details = options.details;
  }
  return NextResponse.json(
    { ok: false, requestId: options.requestId, error },
    { status: options.status, headers },
  );
}

export function mapErrorToResponse(
  err: unknown,
  requestId: string,
  extraHeaders?: HeadersInit,
): NextResponse {
  if (err instanceof ApiError) {
    return jsonError(err.code, err.message, {
      requestId,
      status: err.status,
      details: err.details,
      headers: extraHeaders,
    });
  }

  if (err instanceof DbUnconfiguredError) {
    return jsonError("DB_UNCONFIGURED", err.message, {
      requestId,
      status: 503,
      headers: extraHeaders,
    });
  }

  if (err instanceof DomainError) {
    const statusMap: Record<DomainError["code"], number> = {
      VALIDATION_ERROR: 400,
      MALFORMED_MONEY: 400,
      NOT_FOUND: 404,
      DUPLICATE_TRANSACTION: 409,
      AMBIGUOUS_MATCH: 409,
      RECONCILIATION_LOCKED: 409,
      INVALID_STATE: 409,
    };
    return jsonError(err.code, err.message, {
      requestId,
      status: statusMap[err.code] ?? 400,
      details: err.details,
      headers: extraHeaders,
    });
  }

  if (err instanceof ZodError) {
    return jsonError("VALIDATION_ERROR", "Invalid request payload", {
      requestId,
      status: 400,
      details: z.flattenError(err),
      headers: extraHeaders,
    });
  }

  if (err instanceof SyntaxError) {
    return jsonError("INVALID_JSON", "Request body must be valid JSON", {
      requestId,
      status: 400,
      headers: extraHeaders,
    });
  }

  return jsonError("INTERNAL_ERROR", "An unexpected error occurred", {
    requestId,
    status: 500,
    headers: extraHeaders,
  });
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) {
    throw new SyntaxError("Empty JSON body");
  }
  return JSON.parse(text) as unknown;
}

export async function readOptionalJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text.trim()) return {};
  const parsed = JSON.parse(text) as unknown;
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ApiError(
      "VALIDATION_ERROR",
      400,
      "Request body must be a JSON object",
    );
  }
  return parsed as Record<string, unknown>;
}

export interface ApiRouteHandlerContext {
  requestId: string;
  auth: AuthSuccess;
  db: ServerContext;
  headers: Headers;
}

export async function withApiRoute(
  request: Request,
  options: {
    scope: AuthScope;
    rateLimitBucket: RateLimitBucket;
    rawResponse?: boolean;
  },
  handler: (ctx: ApiRouteHandlerContext) => Promise<NextResponse>,
): Promise<NextResponse> {
  const requestId = resolveRequestId(request);
  const auth = authenticateRequest(request, options.scope);
  if (!auth.ok) {
    return jsonError(auth.code, auth.message, {
      requestId,
      status: auth.status,
    });
  }

  const rlHeaders = new Headers();
  const rl = checkRateLimit(
    options.rateLimitBucket,
    getClientIdentifier(request, auth.tokenId),
  );
  applyRateLimitHeaders(rlHeaders, rl);

  if (!rl.allowed) {
    return jsonError(
      "RATE_LIMITED",
      "Rate limit exceeded. Please retry later.",
      {
        requestId,
        status: 429,
        headers: rlHeaders,
      },
    );
  }

  try {
    const db = getServerContext();
    const response = await handler({
      requestId,
      auth,
      db,
      headers: rlHeaders,
    });
    response.headers.set("x-request-id", requestId);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    for (const [k, v] of rlHeaders.entries()) {
      response.headers.set(k, v);
    }
    return response;
  } catch (err) {
    return mapErrorToResponse(err, requestId, rlHeaders);
  }
}
