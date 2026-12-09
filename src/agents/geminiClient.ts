import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { sanitizeErrorMessage } from "@/lib/security";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const DEFAULT_REQUEST_TIMEOUT_MS = 22_000;

export type GeminiCallResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: string; timedOut?: boolean; aborted?: boolean };

export type GeminiGenerateFn = (params: {
  apiKey: string;
  model: string;
  userPrompt: string;
  systemPrompt: string;
  temperature: number;
  abortSignal: AbortSignal;
  timeoutMs: number;
}) => Promise<{ text?: string }>;

/** Checks whether a server-side Gemini API key is configured. */
export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return typeof key === "string" && key.trim().length > 10;
}

/** Strips accidental markdown code fences from JSON responses. */
function extractJsonPayload(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

let cachedAiClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (cachedAiClient && cachedAiClient.apiKey === apiKey) {
    return cachedAiClient.client;
  }
  const client = new GoogleGenAI({ apiKey });
  cachedAiClient = { apiKey, client };
  return client;
}

const defaultGenerateContent: GeminiGenerateFn = async ({
  apiKey,
  model,
  userPrompt,
  systemPrompt,
  temperature,
  abortSignal,
  timeoutMs,
}) => {
  const ai = getGeminiClient(apiKey);
  return ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      temperature,
      responseMimeType: "application/json",
      abortSignal,
      httpOptions: { timeout: timeoutMs },
    },
  });
};

/**
 * Calls the Gemini API strictly on the server with genuine AbortController
 * transport cancellation, bounded timeout, and strict Zod validation.
 * Never leaks API keys or stack traces.
 */
export async function callGeminiStructured<Schema extends z.ZodTypeAny>(options: {
  systemPrompt: string;
  userPrompt: string;
  schema: Schema;
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  generateFn?: GeminiGenerateFn;
}): Promise<GeminiCallResult<z.output<Schema>>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      reason: "GEMINI_API_KEY is not configured in server environment.",
    };
  }

  if (options.signal?.aborted) {
    return {
      ok: false,
      reason: "Planning request was cancelled by the client.",
      aborted: true,
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  let abortedByCaller = false;

  const onCallerAbort = () => {
    abortedByCaller = true;
    controller.abort(new Error("Caller aborted request."));
  };

  if (options.signal) {
    options.signal.addEventListener("abort", onCallerAbort, { once: true });
  }

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Gemini request timed out after ${timeoutMs}ms.`));
  }, timeoutMs);

  const generateFn = options.generateFn ?? defaultGenerateContent;

  try {
    const responsePromise = generateFn({
      apiKey,
      model: DEFAULT_MODEL,
      userPrompt: options.userPrompt,
      systemPrompt: options.systemPrompt,
      temperature: options.temperature ?? 0.3,
      abortSignal: controller.signal,
      timeoutMs,
    });

    // Attach catch handler so a late rejection after abort/timeout never becomes unhandled
    responsePromise.catch(() => {});

    const abortPromise = new Promise<never>((_, reject) => {
      if (controller.signal.aborted) {
        reject(
          controller.signal.reason instanceof Error
            ? controller.signal.reason
            : new Error("Gemini request aborted.")
        );
        return;
      }
      controller.signal.addEventListener(
        "abort",
        () => {
          reject(
            controller.signal.reason instanceof Error
              ? controller.signal.reason
              : new Error("Gemini request aborted.")
          );
        },
        { once: true }
      );
    });

    const response = await Promise.race([responsePromise, abortPromise]);
    const text = response.text;

    if (!text || text.trim().length === 0) {
      return { ok: false, reason: "Gemini returned an empty response." };
    }

    const jsonText = extractJsonPayload(text);
    const parsedJson: unknown = JSON.parse(jsonText);
    const validated = options.schema.safeParse(parsedJson);

    if (!validated.success) {
      const firstErr = validated.error.issues[0];
      return {
        ok: false,
        reason: `Gemini output failed schema validation (${firstErr?.path.join(".")}: ${firstErr?.message}).`,
      };
    }

    return { ok: true, data: validated.data, model: DEFAULT_MODEL };
  } catch (err) {
    if (abortedByCaller) {
      return {
        ok: false,
        reason: "Planning request was cancelled by the client.",
        aborted: true,
      };
    }
    if (timedOut) {
      return {
        ok: false,
        reason: `Gemini request timed out after ${timeoutMs}ms.`,
        timedOut: true,
      };
    }
    return {
      ok: false,
      reason: sanitizeErrorMessage(err, "Unexpected Gemini service error."),
    };
  } finally {
    clearTimeout(timeout);
    if (options.signal) {
      options.signal.removeEventListener("abort", onCallerAbort);
    }
  }
}
