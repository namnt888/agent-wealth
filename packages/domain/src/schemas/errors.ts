export type DomainErrorCode =
  | "VALIDATION_ERROR"
  | "MALFORMED_MONEY"
  | "AMBIGUOUS_MATCH"
  | "NOT_FOUND"
  | "DUPLICATE_TRANSACTION"
  | "RECONCILIATION_LOCKED"
  | "INVALID_STATE";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}
