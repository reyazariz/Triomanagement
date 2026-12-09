import { z } from "zod";
import {
  EventInput,
  EventInputSchema,
  VerifiedEventPlan,
  VerifiedEventPlanSchema,
} from "./schemas";

/**
 * Safely parses and Zod-validates JSON stored in client localStorage.
 * Returns null instead of throwing or returning unvalidated objects on corrupt/stale data.
 */
export function parseStoredJson<Schema extends z.ZodTypeAny>(
  raw: string | null,
  schema: Schema
): z.output<Schema> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = schema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function loadStoredEventInput(raw: string | null): EventInput | null {
  return parseStoredJson(raw, EventInputSchema);
}

export function loadStoredVerifiedPlan(
  raw: string | null
): VerifiedEventPlan | null {
  return parseStoredJson(raw, VerifiedEventPlanSchema);
}
