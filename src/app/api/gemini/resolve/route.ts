import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

interface ResolveBody {
  mode: "ping" | "diagnose" | "copilot";
  apiKey?: string;
  oauthToken?: string;
  model?: string;
  systemPrompt?: string;
  snapshot?: unknown;
  question?: string;
  context?: Record<string, unknown>;
}

export async function GET() {
  return NextResponse.json({
    serverKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    oauthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ResolveBody;
    const model = body.model || "gemini-2.5-flash";
    const keyToUse = body.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || "";

    if (!keyToUse && !body.oauthToken) {
      return NextResponse.json(
        { error: "No Gemini API key or Google OAuth session connected. Open Connect Gemini first." },
        { status: 401 }
      );
    }

    // If an OAuth access token is supplied without an API key, call the Generative Language REST endpoint directly with Bearer token.
    if (!keyToUse && body.oauthToken) {
      const promptText =
        body.mode === "ping"
          ? "Respond with OK"
          : body.mode === "diagnose"
          ? `${body.systemPrompt ?? ""}\n\nDiagnostic Snapshot:\n${JSON.stringify(body.snapshot, null, 2)}`
          : `You are THE LAST THEORY AI Copilot (aspect ratio: ${String(body.context?.aspectRatio ?? "9:16")}, scenes: ${String(body.context?.sceneCount ?? 0)}). Answer concisely:\n${body.question ?? ""}`;

      const restRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${body.oauthToken}`,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: promptText }] }],
          }),
        }
      );
      if (!restRes.ok) {
        const errText = await restRes.text();
        return NextResponse.json(
          { error: `Gemini OAuth call failed (${restRes.status}): ${errText.slice(0, 240)}` },
          { status: restRes.status }
        );
      }
      const data = (await restRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      return body.mode === "ping"
        ? NextResponse.json({ ok: true, modelUsed: model })
        : NextResponse.json({ text, modelUsed: model });
    }

    // Official @google/genai SDK path
    const ai = new GoogleGenAI({ apiKey: keyToUse });

    if (body.mode === "ping") {
      const pingRes = await ai.models.generateContent({
        model,
        contents: "Reply with the single word: OK",
      });
      return NextResponse.json({
        ok: Boolean(pingRes.text),
        modelUsed: model,
      });
    }

    if (body.mode === "diagnose") {
      const prompt = `${body.systemPrompt ?? ""}\n\nSanitized Diagnostic Snapshot:\n${JSON.stringify(body.snapshot, null, 2)}`;
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });
      return NextResponse.json({
        text: response.text ?? "{}",
        modelUsed: model,
      });
    }

    // In-Editor AI Copilot
    const copilotPrompt = `You are the concise in-editor AI Copilot inside THE LAST THEORY (browser-based motion-graphics & reel maker with Canvas 2D, Web Audio, auto-captions, transitions, color grading, and MediaRecorder export).
Current project context: ${JSON.stringify(body.context ?? {})}
User question: ${body.question ?? ""}
Respond in 2-5 crisp sentences or short bullet points with practical THE LAST THEORY workflow guidance.`;

    const response = await ai.models.generateContent({
      model,
      contents: copilotPrompt,
    });

    return NextResponse.json({
      text: response.text ?? "No response generated.",
      modelUsed: model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected Gemini API error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
