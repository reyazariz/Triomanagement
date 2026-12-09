import { NextRequest, NextResponse } from "next/server";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import { StreamEvent } from "@/lib/schemas";
import { validateEventInput } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawRecord =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const forceDeterministic = Boolean(rawRecord.forceDeterministic);

  const validation = validateEventInput(rawRecord);
  if (!validation.valid) {
    return NextResponse.json(
      {
        error: "Validation failed for event configuration.",
        fieldErrors: validation.errors,
      },
      { status: 400 }
    );
  }

  const streamMode = req.headers.get("accept")?.includes("application/x-ndjson");

  if (!streamMode) {
    try {
      const plan = await orchestrateEventPlan({
        rawInput: validation.data,
        forceDeterministic,
      });
      return NextResponse.json({ plan }, { status: 200 });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to orchestrate event plan.";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Stream closed by client
        }
      };

      try {
        await orchestrateEventPlan({
          rawInput: validation.data,
          forceDeterministic,
          onEvent: send,
        });
      } catch (err) {
        const safeMsg =
          err instanceof Error
            ? err.message
            : "An unexpected error occurred during event planning.";
        send({ type: "error", message: safeMsg });
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
