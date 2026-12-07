import { connection, NextResponse } from "next/server";
import { getGenerationConfig } from "@/lib/generation/config";
import { GenerationError } from "@/lib/generation/errors";
import { createAICreative, createSmartDesign } from "@/lib/generation/providers";
import {
  acquireGenerationSlot,
  takeGenerationRequest,
} from "@/lib/generation/rate-limit";
import { generateRequestSchema } from "@/lib/generation/validation";

const MAX_REQUEST_BYTES = 250_000;

export async function GET() {
  await connection();
  const config = getGenerationConfig();
  return NextResponse.json({
    smartDesignAvailable: Boolean(config.apiKey),
    aiCreativeAvailable: Boolean(config.apiKey && config.paidImageEnabled),
  });
}

export async function POST(request: Request) {
  await connection();

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return errorResponse("cross_origin_request", "Cross-origin requests are not accepted.", 403);
  }

  const address =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (!takeGenerationRequest(address)) {
    return errorResponse("rate_limited", "Too many generation requests. Try again shortly.", 429);
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return errorResponse("invalid_content_type", "Send a JSON request body.", 415);
  }

  let payload: unknown;
  try {
    payload = await readJsonBody(request);
  } catch (error) {
    if (error instanceof GenerationError) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = generateRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_request",
          message: "The generation request or listing data is invalid.",
        },
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  const config = getGenerationConfig();
  if (parsed.data.mode === "ai-creative") {
    if (!config.paidImageEnabled) {
      const hasKey = Boolean(config.apiKey);
      return NextResponse.json(
        {
          error: {
            code: "paid_generation_disabled",
            message: "AI Creative is disabled. No paid image request was made.",
          },
          provider: "ai-creative",
          model: config.imageModel,
          fallbackAvailable: hasKey
            ? {
                mode: "smart-design",
                message: "You can explicitly continue with Smart Design.",
              }
            : {
                mode: "manual-template",
                message: "Configure Gemini to use Smart Design, or use a manual template.",
              },
        },
        { status: 403 },
      );
    }
    if (!config.apiKey) {
      return NextResponse.json(
        {
          error: {
            code: "api_key_missing",
            message: "GEMINI_API_KEY is not configured.",
          },
          provider: "ai-creative",
          model: config.imageModel,
          fallbackAvailable: {
            mode: "manual-template",
            message: "Use a manual template instead.",
          },
        },
        { status: 503 },
      );
    }

    const release = acquireGenerationSlot();
    if (!release) {
      return errorResponse(
        "generation_busy",
        "Generation is busy. Try again shortly.",
        429,
      );
    }
    try {
      const result = await createAICreative(
        config.apiKey,
        config.imageModel,
        parsed.data.listing,
        parsed.data.design,
        parsed.data.preferences,
      );
      return NextResponse.json(result);
    } catch (error) {
      return providerErrorResponse(
        error,
        "ai-creative",
        config.imageModel,
        "smart-design",
        "Smart Design is available as an explicit fallback.",
      );
    } finally {
      release();
    }
  }

  if (!config.apiKey) {
    return NextResponse.json(
      {
        error: {
          code: "api_key_missing",
          message: "GEMINI_API_KEY is not configured.",
        },
        provider: "smart-design",
        model: config.textModel,
        fallbackAvailable: {
          mode: "manual-template",
          message: "Use the manual template; it will not be labelled AI-generated.",
        },
      },
      { status: 503 },
    );
  }

  const release = acquireGenerationSlot();
  if (!release) {
    return errorResponse(
      "generation_busy",
      "Generation is busy. Try again shortly.",
      429,
    );
  }
  try {
    const result = await createSmartDesign(
      config.apiKey,
      config.textModel,
      parsed.data.listings,
      parsed.data.preferences,
    );
    return NextResponse.json(result);
  } catch (error) {
    return providerErrorResponse(
      error,
      "smart-design",
      config.textModel,
      "manual-template",
      "Use the manual template; it will not be labelled AI-generated.",
    );
  } finally {
    release();
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_REQUEST_BYTES) {
    throw new GenerationError(
      "Generation request body is too large.",
      "request_too_large",
      413,
    );
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new GenerationError("Request body is empty.", "invalid_json", 400);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new GenerationError(
          "Generation request body is too large.",
          "request_too_large",
          413,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new GenerationError("Request body must be valid JSON.", "invalid_json", 400);
  }
}

function providerErrorResponse(
  error: unknown,
  provider: "smart-design" | "ai-creative",
  model: string,
  fallbackMode: "smart-design" | "manual-template",
  fallbackMessage: string,
) {
  const failure =
    error instanceof GenerationError
      ? error
      : new GenerationError(
          "Generation failed. Try again or choose an available fallback.",
          "generation_failed",
          502,
        );
  return NextResponse.json(
    {
      error: { code: failure.code, message: failure.message },
      provider,
      model,
      fallbackAvailable: {
        mode: fallbackMode,
        message: fallbackMessage,
      },
    },
    { status: failure.status },
  );
}

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}
