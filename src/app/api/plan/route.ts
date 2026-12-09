import { NextRequest, NextResponse } from "next/server";
import { isGeminiConfigured } from "@/agents/geminiClient";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import {
  DETERMINISTIC_RATE_LIMIT,
  GEMINI_RATE_LIMIT,
  getClientIdentifier,
  planRateLimiter,
} from "@/lib/rateLimit";
import { StreamEvent } from "@/lib/schemas";
import {
  MAX_PLAN_REQUEST_BYTES,
  readBoundedJsonRequest,
  sanitizeErrorMessage,
  validatePlanRequestShape,
} from "@/lib/security";
import { validateEventInput } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // 1. Bounded JSON body read & malformed payload rejection
  const bodyResult = await readBoundedJsonRequest(req, MAX_PLAN_REQUEST_BYTES);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status }
    );
  }

  // 2. Strict shape & field-type validation (reject arrays, unknown fields, bad booleans)
  const shapeResult = validatePlanRequestShape(bodyResult.data);
  if (!shapeResult.ok) {
    return NextResponse.json(
      {
        error: shapeResult.error,
        ...(shapeResult.fieldErrors ? { fieldErrors: shapeResult.fieldErrors } : {}),
      },
      { status: 400 }
    );
  }

  const { forceDeterministic, rawEventInput } = shapeResult;

  // 3. Domain input validation (date, positive budget/guests, custom event name)
  const validation = validateEventInput(rawEventInput);
  if (!validation.valid) {
    return NextResponse.json(
      {
        error: "Validation failed for event configuration.",
        fieldErrors: validation.errors,
      },
      { status: 400 }
    );
  }

  // 4. Rate limiting (stricter bucket when Gemini-backed execution is active)
  const willUseGemini = !forceDeterministic && isGeminiConfigured();
  const policy = willUseGemini ? GEMINI_RATE_LIMIT : DETERMINISTIC_RATE_LIMIT;
  const clientKey = `${willUseGemini ? "gemini" : "det"}:${getClientIdentifier(req.headers)}`;
  const rate = planRateLimiter.consume(clientKey, policy.limit, policy.windowMs);

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Too many planning requests. Please wait before submitting another brief.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Strategy": rate.strategy,
        },
      }
    );
  }

  const streamMode = req.headers.get("accept")?.includes("application/x-ndjson");

  if (!streamMode) {
    try {
      const plan = await orchestrateEventPlan({
        rawInput: validation.data,
        forceDeterministic,
        signal: req.signal,
      });
      return NextResponse.json(
        { plan },
        {
          status: 200,
          headers: {
            "X-RateLimit-Limit": String(rate.limit),
            "X-RateLimit-Remaining": String(rate.remaining),
            "X-RateLimit-Strategy": rate.strategy,
          },
        }
      );
    } catch (err) {
      if (req.signal.aborted) {
        return NextResponse.json(
          { error: "Planning request was cancelled." },
          { status: 499 }
        );
      }
      return NextResponse.json(
        {
          error: sanitizeErrorMessage(
            err,
            "Failed to generate event plan. Please try again."
          ),
        },
        { status: 500 }
      );
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const safeClose = () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Already closed/errored
          }
        }
      };

      const send = (event: StreamEvent) => {
        if (closed || req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        await orchestrateEventPlan({
          rawInput: validation.data,
          forceDeterministic,
          signal: req.signal,
          onEvent: send,
        });
      } catch (err) {
        if (!req.signal.aborted) {
          send({
            type: "error",
            message: sanitizeErrorMessage(
              err,
              "An unexpected error occurred during event planning."
            ),
          });
        }
      } finally {
        safeClose();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "X-RateLimit-Limit": String(rate.limit),
      "X-RateLimit-Remaining": String(rate.remaining),
      "X-RateLimit-Strategy": rate.strategy,
    },
  });
}
