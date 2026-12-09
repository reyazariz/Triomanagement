import { VerifiedEventPlan } from "./schemas";

/**
 * Public-safe share snapshot that intentionally omits private organizer notes,
 * raw activity logs, and internal fallback diagnostics.
 */
export interface PublicShareSnapshot {
  v: 1;
  id: string;
  eventType: VerifiedEventPlan["input"]["eventType"];
  customEventName?: string;
  eventDate: string;
  totalBudget: number;
  guestCount: number;
  currency: VerifiedEventPlan["input"]["currency"];
  verificationStatus: VerifiedEventPlan["verificationStatus"];
  costPerGuestCents: number;
  schedule: {
    title: string;
    startTime: string;
    endTime: string;
    location: string;
  }[];
  budget: {
    category: string;
    allocatedCents: number;
    percentage: number;
  }[];
}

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
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as PublicShareSnapshot;
    if (parsed && parsed.v === 1 && Array.isArray(parsed.schedule) && Array.isArray(parsed.budget)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
