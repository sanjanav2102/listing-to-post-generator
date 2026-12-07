export class GenerationError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GenerationError";
  }
}

export function mapGeminiError(error: unknown): GenerationError {
  const record =
    error && typeof error === "object"
      ? (error as { status?: unknown; message?: unknown; code?: unknown })
      : null;
  const status =
    typeof record?.status === "number"
      ? record.status
      : typeof record?.code === "number"
        ? record.code
        : null;

  const message =
    typeof record?.message === "string" ? record.message.toLowerCase() : "";
  if (/api key not valid|api_key_invalid|invalid api key/.test(message)) {
    return new GenerationError(
      "GEMINI_API_KEY is invalid. Configure a valid Gemini API key.",
      "api_key_invalid",
      503,
    );
  }
  if (/resource_exhausted|quota/.test(message)) {
    return new GenerationError(
      "Gemini quota is temporarily unavailable. Try again later.",
      "quota_exceeded",
      429,
    );
  }
  if (/permission|billing|not authorized/.test(message)) {
    return new GenerationError(
      "Gemini rejected the API key or billing is not enabled for this model.",
      "provider_access_denied",
      503,
    );
  }

  if (status === 429) {
    return new GenerationError(
      "Gemini quota is temporarily unavailable. Try again later.",
      "quota_exceeded",
      429,
    );
  }
  if (status === 401 || status === 403) {
    return new GenerationError(
      "Gemini rejected the API key or billing is not enabled for this model.",
      "provider_access_denied",
      503,
    );
  }
  if (status === 404) {
    return new GenerationError(
      "The configured Gemini model is unavailable.",
      "model_unavailable",
      503,
    );
  }
  if (status === 400) {
    const diagnosticMessage =
      typeof record?.message === "string"
        ? record.message
            .replace(/\bAIza[\w-]{20,}\b/g, "[redacted]")
            .replace(/data:image\/[^;]+;base64,[a-z0-9+/=]+/gi, "[image redacted]")
            .slice(0, 240)
        : "";
    console.warn(
      `[generation] Gemini rejected a request (HTTP ${status}): ${diagnosticMessage}`,
    );
    return new GenerationError(
      "Gemini rejected the request. Check the configured model and request limits.",
      "provider_request_rejected",
      502,
    );
  }

  if (/api key|api_key/.test(message)) {
    return new GenerationError(
      "Gemini rejected the API key or billing is not enabled for this model.",
      "provider_access_denied",
      503,
    );
  }

  return new GenerationError(
    "Gemini generation failed. Review the error details and retry when ready.",
    "provider_failure",
    502,
  );
}
