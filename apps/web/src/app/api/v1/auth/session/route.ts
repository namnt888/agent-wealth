import { z } from "zod";
import {
  authenticateToken,
  buildClearSessionCookie,
  buildSetSessionCookie,
  createSessionCookieValue,
  extractSessionFromRequest,
} from "../../../../../lib/auth";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  resolveRequestId,
} from "../../../../../lib/http";

const SessionLoginSchema = z.object({
  token: z.string().min(1, "API token is required").max(512),
});

export async function GET(request: Request) {
  const requestId = resolveRequestId(request);
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const bearerResult = authenticateToken(authHeader.slice(7));
    if (bearerResult.ok) {
      return jsonOk(
        {
          authenticated: true,
          scope: bearerResult.scope,
          tokenId: bearerResult.tokenId,
        },
        { requestId },
      );
    }
  }

  const session = extractSessionFromRequest(request);
  if (!session) {
    return jsonOk({ authenticated: false, scope: null }, { requestId });
  }

  return jsonOk(
    {
      authenticated: true,
      scope: session.scope,
      tokenId: session.tokenId,
    },
    { requestId },
  );
}

export async function POST(request: Request) {
  const requestId = resolveRequestId(request);
  try {
    const raw = await readJsonBody(request);
    const parsed = SessionLoginSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError("VALIDATION_ERROR", "API token is required", {
        requestId,
        status: 400,
      });
    }

    const result = authenticateToken(parsed.data.token);
    if (!result.ok) {
      return jsonError(result.code, result.message, {
        requestId,
        status: result.status,
      });
    }

    const cookieValue = createSessionCookieValue(result.scope, result.tokenId);
    const response = jsonOk(
      {
        authenticated: true,
        scope: result.scope,
        tokenId: result.tokenId,
      },
      { requestId },
    );
    response.headers.set(
      "Set-Cookie",
      buildSetSessionCookie(cookieValue, request),
    );
    return response;
  } catch (err) {
    if (err instanceof SyntaxError) {
      return jsonError("INVALID_JSON", "Request body must be valid JSON", {
        requestId,
        status: 400,
      });
    }
    return jsonError("INTERNAL_ERROR", "Failed to create session", {
      requestId,
      status: 500,
    });
  }
}

export async function DELETE(request: Request) {
  const requestId = resolveRequestId(request);
  const response = jsonOk({ authenticated: false, scope: null }, { requestId });
  response.headers.set("Set-Cookie", buildClearSessionCookie(request));
  return response;
}
