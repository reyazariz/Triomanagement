import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const REQUEST_TIMEOUT_MS = 22_000;

export type GeminiCallResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: string };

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

/**
 * Calls the Gemini API strictly on the server with timeout protection
 * and strict Zod validation. Never leaks API keys or stack traces.
 */
export async function callGeminiStructured<Schema extends z.ZodTypeAny>(options: {
  systemPrompt: string;
  userPrompt: string;
  schema: Schema;
  temperature?: number;
}): Promise<GeminiCallResult<z.output<Schema>>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      reason: "GEMINI_API_KEY is not configured in server environment.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const responsePromise = ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: options.userPrompt,
      config: {
        systemInstruction: options.systemPrompt,
        temperature: options.temperature ?? 0.3,
        responseMimeType: "application/json",
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        reject(new Error("Gemini request timed out."));
      });
    });

    const response = await Promise.race([responsePromise, timeoutPromise]);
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
    const message =
      err instanceof Error ? err.message : "Unexpected Gemini service error.";
    // Sanitize so credentials or internal stack traces never bubble up
    const safeMessage = message.replace(/AIza[0-9A-Za-z-_]{20,}/g, "[REDACTED]");
    return { ok: false, reason: safeMessage };
  } finally {
    clearTimeout(timeout);
  }
}
