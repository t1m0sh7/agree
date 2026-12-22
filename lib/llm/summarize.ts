import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { meetingSummarySchema, type MeetingSummary } from "../schema";
import { LlmError, MissingApiKeyError } from "./errors";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";

const DEFAULT_MODEL = "claude-sonnet-5-6";
const MAX_TOKENS = 8_000; // ограничивает цену ответа; сюда входят и рассуждения модели
const TOTAL_TIMEOUT_MS = 45_000;

const outputFormat = zodOutputFormat(meetingSummarySchema);

export async function summarizeMeeting(transcript: string): Promise<MeetingSummary> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new MissingApiKeyError();

  // logLevel "off": иначе ANTHROPIC_LOG=debug вывел бы текст встречи в лог.
  // maxRetries 0: иначе при 429 SDK ждал бы retry-after, и вместо rate_limited вышел бы таймаут.
  const client = new Anthropic({ apiKey, logLevel: "off", maxRetries: 0 });

  // Опция timeout в SDK действует только до заголовков ответа, сигнал ограничивает и чтение тела.
  const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);

  try {
    const response = await client.messages.create(
      {
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserMessage(transcript) }],
        output_config: { effort: "medium", format: outputFormat },
      },
      { signal },
    );
    return readSummary(response);
  } catch (error) {
    throw toLlmError(error, signal);
  }
}

function readSummary(response: Anthropic.Message): MeetingSummary {
  // Отказ (refusal), лимит токенов (max_tokens) и другие остановки: ответу нельзя доверять,
  // даже если в нем оказался целый JSON.
  if (response.stop_reason !== "end_turn") {
    throw new LlmError("llm_failed", `stop_${response.stop_reason}`);
  }
  const text = response.content.find((block) => block.type === "text")?.text ?? "";
  const { summary, tasks } = outputFormat.parse(text); // не JSON или не по схеме: бросает AnthropicError
  return {
    summary,
    tasks: tasks.map((task) => ({
      title: task.title,
      assignee: task.assignee || null,
      deadline: task.deadline || null,
    })),
  };
}

function toLlmError(error: unknown, signal: AbortSignal): unknown {
  if (error instanceof LlmError) return error;
  if (signal.aborted || error instanceof Anthropic.APIConnectionTimeoutError) {
    return new LlmError("llm_timeout");
  }
  if (error instanceof Anthropic.RateLimitError) return new LlmError("rate_limited", "api_429");
  if (error instanceof Anthropic.APIConnectionError) return new LlmError("llm_failed", "connection");
  if (error instanceof Anthropic.APIError) return new LlmError("llm_failed", `api_${error.status}`);
  if (error instanceof Anthropic.AnthropicError) return new LlmError("llm_failed", "invalid_output");
  return error; // ошибка в нашем коде, роут ответит internal
}
