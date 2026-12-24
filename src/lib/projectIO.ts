import type { ReelForgeProject } from "@/types/studio";
import { loadAssetBlob, saveAssetBlob } from "./idb";
import { PROJECT_SCHEMA_VERSION } from "./constants";
import { downloadBlob, uid } from "./utils";

const MAX_EMBED_BYTES = 1.5 * 1024 * 1024; // 1.5 MB threshold for inline DataURL embedding

export interface ReelForgeBundle {
  format: "thelasttheory.project" | "reelforge.project";
  schemaVersion: number;
  exportedAt: string;
  project: ReelForgeProject;
  embeddedAssets: Record<string, { mimeType: string; dataUrl: string; fileName?: string }>;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Failed reading blob"));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = /data:([^;]+)/.exec(header);
  const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mimeType });
}

export async function exportProjectFile(
  project: ReelForgeProject,
  embedSmallAssets = true
): Promise<{ fileName: string; embeddedCount: number; skippedCount: number }> {
  const embeddedAssets: ReelForgeBundle["embeddedAssets"] = {};
  let embeddedCount = 0;
  let skippedCount = 0;

  const tryEmbed = async (assetId?: string, fileName?: string) => {
    if (!embedSmallAssets || !assetId) return;
    const blob = await loadAssetBlob(assetId);
    if (!blob) return;
    if (blob.size <= MAX_EMBED_BYTES) {
      embeddedAssets[assetId] = {
        mimeType: blob.type || "application/octet-stream",
        dataUrl: await blobToDataUrl(blob),
        fileName,
      };
      embeddedCount++;
    } else {
      skippedCount++;
    }
  };

  await tryEmbed(project.voiceover.assetId, project.voiceover.fileName);
  for (const scene of project.scenes) {
    if (scene.media.type !== "procedural") {
      await tryEmbed(scene.media.assetId, scene.media.fileName);
    }
  }

  const sanitizedProject: ReelForgeProject = {
    ...project,
    version: PROJECT_SCHEMA_VERSION,
    scenes: project.scenes.map((s) => ({
      ...s,
      media: {
        ...s.media,
        objectUrl: undefined,
      },
    })),
  };

  const bundle: ReelForgeBundle = {
    format: "thelasttheory.project",
    schemaVersion: PROJECT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    project: sanitizedProject,
    embeddedAssets,
  };

  const safeSlug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "the-last-theory-project";
  const fileName = `${safeSlug}.thelasttheory.json`;
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  downloadBlob(blob, fileName);

  return { fileName, embeddedCount, skippedCount };
}

export async function importProjectFile(file: File): Promise<{
  project: ReelForgeProject;
  missingAssetRefs: Array<{ kind: "voiceover" | "scene"; sceneId?: string; label: string; fileName?: string }>;
}> {
  const raw = await file.text();
  const parsed = JSON.parse(raw) as ReelForgeBundle | ReelForgeProject;

  const isBundle =
    typeof parsed === "object" &&
    parsed !== null &&
    "format" in parsed &&
    (parsed.format === "thelasttheory.project" || parsed.format === "reelforge.project");

  const project: ReelForgeProject = isBundle
    ? (parsed as ReelForgeBundle).project
    : (parsed as ReelForgeProject);

  if (!project || !Array.isArray(project.scenes)) {
    throw new Error("Invalid .thelasttheory.json file: missing project scenes array.");
  }

  // Assign a fresh ID on import to avoid silently overwriting active work
  const imported: ReelForgeProject = {
    ...project,
    id: uid("proj"),
    updatedAt: Date.now(),
    scenes: project.scenes.map((s) => ({
      ...s,
      media: {
        ...s.media,
        objectUrl: undefined,
        missingOnImport: false,
      },
    })),
    voiceover: {
      ...project.voiceover,
      missingOnImport: false,
    },
  };

  const embedded = isBundle ? (parsed as ReelForgeBundle).embeddedAssets ?? {} : {};
  const missingAssetRefs: Array<{
    kind: "voiceover" | "scene";
    sceneId?: string;
    label: string;
    fileName?: string;
  }> = [];

  for (const [assetId, info] of Object.entries(embedded)) {
    try {
      const blob = dataUrlToBlob(info.dataUrl);
      await saveAssetBlob(assetId, blob);
    } catch {
      // will be caught as missing below
    }
  }

  if (imported.voiceover.assetId) {
    const exists = await loadAssetBlob(imported.voiceover.assetId);
    if (!exists) {
      imported.voiceover.missingOnImport = true;
      missingAssetRefs.push({
        kind: "voiceover",
        label: "Voiceover Audio",
        fileName: imported.voiceover.fileName,
      });
    }
  }

  for (const scene of imported.scenes) {
    if (scene.media.type !== "procedural" && scene.media.assetId) {
      const exists = await loadAssetBlob(scene.media.assetId);
      if (!exists) {
        scene.media.missingOnImport = true;
        missingAssetRefs.push({
          kind: "scene",
          sceneId: scene.id,
          label: scene.label,
          fileName: scene.media.fileName,
        });
      }
    }
  }

  return { project: imported, missingAssetRefs };
}
