import { connection } from "next/server";
import { NextResponse } from "next/server";
import { extractListings, ListingRequestError } from "@/lib/extract";
import { extractRequestSchema } from "@/lib/validators/extract";

export async function POST(request: Request) {
  await connection();

  let payload: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 20_000) {
      return NextResponse.json(
        { error: "Request body is too large." },
        { status: 400 },
      );
    }
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const parsed = extractRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide 3 or 4 listing URLs." },
      { status: 400 },
    );
  }

  try {
    const results = await extractListings(parsed.data.urls);
    return NextResponse.json({ results });
  } catch (error) {
    const message =
      error instanceof ListingRequestError
        ? error.message
        : "Could not extract listings.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
