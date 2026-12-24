import { NextResponse } from "next/server";

/**
 * Modular ASR / Forced-Alignment endpoint hook.
 * Connect a cloud Whisper or word-level forced-alignment API via `ASR_API_URL` and `ASR_API_KEY`.
 * Returns `{ configured: false }` when unset so THE LAST THEORY seamlessly uses its built-in
 * 20ms RMS Energy Envelope + syllable weighting caption mapper.
 */
export async function POST(req: Request) {
  const apiUrl = process.env.ASR_API_URL;
  const apiKey = process.env.ASR_API_KEY;

  if (!apiUrl || !apiKey) {
    return NextResponse.json({
      configured: false,
      provider: "local_fallback",
      message:
        "Cloud ASR is not configured. Using built-in 20ms RMS Energy Envelope + syllable alignment.",
    });
  }

  try {
    const incoming = await req.formData();
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: incoming,
    });
    if (!res.ok) {
      return NextResponse.json(
        { configured: true, error: `ASR upstream failed (${res.status})` },
        { status: res.status }
      );
    }
    const payload = await res.json();
    return NextResponse.json({ configured: true, ...payload });
  } catch (err) {
    return NextResponse.json(
      { configured: true, error: err instanceof Error ? err.message : "ASR request error" },
      { status: 500 }
    );
  }
}
