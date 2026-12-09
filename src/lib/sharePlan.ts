import { z } from "zod";
import {
  CurrencySchema,
  EventTypeSchema,
  VerificationStatusSchema,
  VerifiedEventPlan,
} from "./schemas";

export const MAX_SHARE_TOKEN_LENGTH = 16_384;

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;

export const PublicShareScheduleItemSchema = z
  .object({
    title: z.string().min(1).max(160),
    startTime: z.string().regex(HHMM_REGEX),
    endTime: z.string().regex(HHMM_REGEX),
    location: z.string().min(1).max(160),
  })
  .strict();

export const PublicShareBudgetItemSchema = z
  .object({
    category: z.string().min(1).max(120),
    allocatedCents: z.number().int().nonnegative(),
    percentage: z.number().finite().min(0).max(100),
  })
  .strict();

export const PublicShareSnapshotSchema = z
  .object({
    v: z.literal(1),
    id: z.string().min(1).max(64),
    eventType: EventTypeSchema,
    customEventName: z.string().trim().min(1).max(80).optional(),
    eventDate: z.string().regex(ISO_DATE_REGEX),
    totalBudget: z.number().finite().positive().max(100_000_000),
    guestCount: z.number().int().min(1).max(100_000),
    currency: CurrencySchema,
    verificationStatus: VerificationStatusSchema,
    costPerGuestCents: z.number().int().nonnegative(),
    schedule: z.array(PublicShareScheduleItemSchema).min(1).max(60),
    budget: z.array(PublicShareBudgetItemSchema).min(1).max(30),
  })
  .strict()
  .superRefine((data, ctx) => {
    const [y, m, d] = data.eventDate.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() !== m - 1 ||
      parsed.getUTCDate() !== d
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["eventDate"],
        message: "Invalid calendar date.",
      });
    }
  });

export type PublicShareSnapshot = z.infer<typeof PublicShareSnapshotSchema>;

export function createPublicShareSnapshot(
  plan: VerifiedEventPlan
): PublicShareSnapshot {
  return {
    v: 1,
    id: plan.id,
    eventType: plan.input.eventType,
    ...(plan.input.customEventName
      ? { customEventName: plan.input.customEventName }
      : {}),
    eventDate: plan.input.eventDate,
    totalBudget: plan.input.totalBudget,
    guestCount: plan.input.guestCount,
    currency: plan.input.currency,
    verificationStatus: plan.verificationStatus,
    costPerGuestCents: plan.workhorse.costPerGuestCents,
    schedule: plan.workhorse.schedule.map((s) => ({
      title: s.title,
      startTime: s.startTime,
      endTime: s.endTime,
      location: s.location,
    })),
    budget: plan.workhorse.budgetBreakdown.map((b) => ({
      category: b.category,
      allocatedCents: b.allocatedCents,
      percentage: b.percentage,
    })),
  };
}

export function encodeShareToken(plan: VerifiedEventPlan): string {
  const snapshot = createPublicShareSnapshot(plan);
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShareToken(token: string): PublicShareSnapshot | null {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    token.length > MAX_SHARE_TOKEN_LENGTH ||
    !BASE64URL_REGEX.test(token)
  ) {
    return null;
  }

  try {
    const remainder = token.length % 4;
    if (remainder === 1) return null;
    const padded = token
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(token.length + ((4 - remainder) % 4), "=");

    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const raw: unknown = JSON.parse(json);
    const validated = PublicShareSnapshotSchema.safeParse(raw);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}
