export class CliApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(options: {
    code: string;
    status: number;
    message: string;
    requestId?: string;
    details?: unknown;
  }) {
    super(options.message);
    this.name = "CliApiError";
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.details = options.details;
  }
}

export interface ApiEnvelope<T> {
  ok: boolean;
  requestId: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface FinanceApiClientOptions {
  apiUrl: string;
  token?: string;
  fetchImpl?: typeof fetch;
}

export class FinanceApiClient {
  private readonly baseUrl: string;
  private readonly token?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FinanceApiClientOptions) {
    this.baseUrl = options.apiUrl.replace(/\/+$/, "");
    this.token = options.token;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(
    path: string,
    init: {
      method?: string;
      body?: unknown;
      authenticated?: boolean;
      idempotencyKey?: string;
    } = {},
  ): Promise<T> {
    const headers = new Headers();
    if (init.authenticated !== false && this.token) {
      headers.set("authorization", `Bearer ${this.token}`);
    }
    if (init.body !== undefined) {
      headers.set("content-type", "application/json");
    }
    if (init.idempotencyKey) {
      headers.set("idempotency-key", init.idempotencyKey);
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });

    const json = (await response.json()) as ApiEnvelope<T> &
      Record<string, unknown>;

    if (!response.ok) {
      throw new CliApiError({
        code: json.error?.code ?? `HTTP_${response.status}`,
        status: response.status,
        message:
          json.error?.message ?? `Request failed with HTTP ${response.status}`,
        requestId:
          typeof json.requestId === "string" ? json.requestId : undefined,
        details: json.error?.details,
      });
    }

    if ("ok" in json && json.ok === true) {
      return json.data as T;
    }
    return json as unknown as T;
  }

  health() {
    return this.request<Record<string, unknown>>("/api/v1/health", {
      authenticated: false,
    });
  }

  balances(params: { type?: string; search?: string; limit?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.type) qs.set("type", params.type);
    if (params.search) qs.set("search", params.search);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    const query = qs.toString();
    return this.request<Array<Record<string, unknown>>>(
      `/api/v1/balances${query ? `?${query}` : ""}`,
    );
  }

  auditBalances(claims: Array<{ label: string; real: string | number }>) {
    return this.request<Array<Record<string, unknown>>>(
      "/api/v1/balances/audit",
      {
        method: "POST",
        body: { claims },
      },
    );
  }

  debts(person?: string) {
    const qs = new URLSearchParams();
    if (person) qs.set("person", person);
    const query = qs.toString();
    return this.request<Array<Record<string, unknown>>>(
      `/api/v1/debts${query ? `?${query}` : ""}`,
    );
  }

  cashback(card?: string) {
    const qs = new URLSearchParams();
    if (card) qs.set("card", card);
    const query = qs.toString();
    return this.request<Array<Record<string, unknown>>>(
      `/api/v1/cashback${query ? `?${query}` : ""}`,
    );
  }

  listTxns(limit = 50) {
    return this.request<Array<Record<string, unknown>>>(
      `/api/v1/txns?limit=${Math.max(1, Math.min(500, Math.round(limit)))}`,
    );
  }

  submitTxn(payload: Record<string, unknown>, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>("/api/v1/txns", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  }

  updateTxn(txnId: string, payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(
      `/api/v1/txns/${encodeURIComponent(txnId)}`,
      {
        method: "PATCH",
        body: payload,
      },
    );
  }

  deleteTxn(txnId: string, overrideLock = false) {
    const qs = overrideLock ? "?overrideLock=true" : "";
    return this.request<Record<string, unknown>>(
      `/api/v1/txns/${encodeURIComponent(txnId)}${qs}`,
      {
        method: "DELETE",
        body: overrideLock ? { overrideLock: true } : undefined,
      },
    );
  }

  confirmRefund(payload: Record<string, unknown>, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>("/api/v1/refunds/confirm", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
  }

  listAliases() {
    return this.request<Array<Record<string, unknown>>>("/api/v1/aliases");
  }

  resolveAlias(query: string, targetType: "account" | "person" = "account") {
    const qs = new URLSearchParams({ query, targetType });
    return this.request<Record<string, unknown>>(
      `/api/v1/aliases?${qs.toString()}`,
    );
  }

  setAlias(payload: {
    alias: string;
    targetName: string;
    targetType?: "account" | "person";
    notes?: string;
  }) {
    return this.request<Record<string, unknown>>("/api/v1/aliases", {
      method: "POST",
      body: payload,
    });
  }

  ask(prompt: string, dryRun = false) {
    return this.request<Record<string, unknown>>("/api/v1/intent", {
      method: "POST",
      body: { prompt, ...(dryRun ? { dryRun: true } : {}) },
    });
  }
}
