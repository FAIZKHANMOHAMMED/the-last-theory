import { NextResponse } from "next/server";
import { serverProjectStore } from "@/lib/serverProjectStore";
import type { ReelForgeProject } from "@/types/studio";

export async function GET() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  return NextResponse.json({
    storage: supabaseConfigured ? "supabase_ready" : "local_memory_adapter",
    projects: Array.from(serverProjectStore.values()).sort((a, b) => b.updatedAt - a.updatedAt),
  });
}

export async function POST(req: Request) {
  try {
    const project = (await req.json()) as ReelForgeProject;
    if (!project?.id || !Array.isArray(project.scenes)) {
      return NextResponse.json({ error: "Invalid project payload" }, { status: 400 });
    }
    const updated: ReelForgeProject = { ...project, updatedAt: Date.now() };
    serverProjectStore.set(updated.id, updated);
    return NextResponse.json({ ok: true, project: updated }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}
