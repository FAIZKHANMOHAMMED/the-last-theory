import { NextResponse } from "next/server";
import { serverProjectStore } from "@/lib/serverProjectStore";
import type { ReelForgeProject } from "@/types/studio";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = serverProjectStore.get(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found in cloud cache" }, { status: 404 });
  }
  return NextResponse.json({ project });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as ReelForgeProject;
    const updated: ReelForgeProject = { ...body, id, updatedAt: Date.now() };
    serverProjectStore.set(id, updated);
    return NextResponse.json({ ok: true, project: updated });
  } catch {
    return NextResponse.json({ error: "Invalid project update payload" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  serverProjectStore.delete(id);
  return NextResponse.json({ ok: true, deletedId: id });
}
