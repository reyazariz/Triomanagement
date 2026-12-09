import { z } from "zod";
import { callGeminiStructured, isGeminiConfigured } from "./geminiClient";

export interface AgentExecutionResult<T> {
  output: T;
  source: "gemini" | "deterministic-fallback";
  fallbackReason?: string;
}

/**
 * Shared execution wrapper for all TRIAD agents:
 * - Attempts structured Gemini generation when configured unless `forceDeterministic` is true
 * - Propagates caller cancellations via `AbortError` instead of swallowing them
 * - Falls back cleanly to the deterministic implementation with explicit reason attribution
 */
export async function executeAgentWithFallback<Schema extends z.ZodTypeAny>(options: {
  systemPrompt: string;
  userPrompt: string;
  schema: Schema;
  temperature: number;
  forceDeterministic?: boolean;
  signal?: AbortSignal;
  onGeminiSuccess?: (data: z.output<Schema>) => z.output<Schema>;
  runFallback: () => z.output<Schema>;
}): Promise<AgentExecutionResult<z.output<Schema>>> {
  const {
    systemPrompt,
    userPrompt,
    schema,
    temperature,
    forceDeterministic = false,
    signal,
    onGeminiSuccess,
    runFallback,
  } = options;

  if (!forceDeterministic && isGeminiConfigured()) {
    const geminiResult = await callGeminiStructured({
      systemPrompt,
      userPrompt,
      schema,
      temperature,
      signal,
    });

    if (geminiResult.ok) {
      return {
        output: onGeminiSuccess ? onGeminiSuccess(geminiResult.data) : geminiResult.data,
        source: "gemini",
      };
    }

    if (geminiResult.aborted) {
      const abortErr = new Error(geminiResult.reason);
      abortErr.name = "AbortError";
      throw abortErr;
    }

    return {
      output: runFallback(),
      source: "deterministic-fallback",
      fallbackReason: geminiResult.reason,
    };
  }

  return {
    output: runFallback(),
    source: "deterministic-fallback",
    fallbackReason: forceDeterministic
      ? "Deterministic mode selected."
      : "GEMINI_API_KEY not configured on server.",
  };
}
