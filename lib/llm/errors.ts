export type LlmErrorCode = "rate_limited" | "llm_failed" | "llm_timeout";

// reason: короткая техническая метка для лога. Текст встречи и ключ в нее не попадают.
export class LlmError extends Error {
  readonly code: LlmErrorCode;
  readonly reason: string;

  constructor(code: LlmErrorCode, reason: string = code) {
    super(`${code}: ${reason}`);
    this.name = "LlmError";
    this.code = code;
    this.reason = reason;
  }
}

export class MissingApiKeyError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set");
    this.name = "MissingApiKeyError";
  }
}
