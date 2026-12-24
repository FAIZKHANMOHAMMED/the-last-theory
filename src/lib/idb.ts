import type { ProjectSummary, ReelForgeProject } from "@/types/studio";
import { getTotalTimelineDuration } from "./utils";

const DB_NAME = "reelforge_studio_db";
const DB_VERSION = 1;
const STORE_PROJECTS = "projects";
const STORE_ASSETS = "assets";
const STORE_BACKUPS = "backups";
const LS_ACTIVE_KEY = "reelforge_active_project_id";
const LS_FALLBACK_PREFIX = "reelforge_proj_";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS);
      }
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        db.createObjectStore(STORE_BACKUPS, { keyPath: "backupId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

function stripEphemeralUrls(project: ReelForgeProject): ReelForgeProject {
  return {
    ...project,
    scenes: project.scenes.map((s) => ({
      ...s,
      media: {
        ...s.media,
        objectUrl: undefined,
      },
    })),
  };
}

export async function saveProjectToDb(project: ReelForgeProject): Promise<void> {
  const clean = stripEphemeralUrls({ ...project, updatedAt: Date.now() });
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).put(clean);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    });
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_ACTIVE_KEY, clean.id);
    }
  } catch {
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(`${LS_FALLBACK_PREFIX}${clean.id}`, JSON.stringify(clean));
        localStorage.setItem(LS_ACTIVE_KEY, clean.id);
      } catch {
        // Storage quota exceeded; ignore silently
      }
    }
  }
}

export async function loadProjectFromDb(id: string): Promise<ReelForgeProject | null> {
  try {
    const db = await openDb();
    const res = await new Promise<ReelForgeProject | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve(req.result as ReelForgeProject | undefined);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    });
    if (res) return res;
  } catch {
    // fall through to localStorage
  }
  if (typeof localStorage !== "undefined") {
    const raw = localStorage.getItem(`${LS_FALLBACK_PREFIX}${id}`);
    if (raw) {
      try {
        return JSON.parse(raw) as ReelForgeProject;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function listProjectsFromDb(): Promise<ProjectSummary[]> {
  let projects: ReelForgeProject[] = [];
  try {
    const db = await openDb();
    projects = await new Promise<ReelForgeProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as ReelForgeProject[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    });
  } catch {
    if (typeof localStorage !== "undefined") {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(LS_FALLBACK_PREFIX)) {
          try {
            const p = JSON.parse(localStorage.getItem(key) ?? "") as ReelForgeProject;
            if (p?.id) projects.push(p);
          } catch {
            // skip invalid
          }
        }
      }
    }
  }

  return projects
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .map((p) => ({
      id: p.id,
      name: p.name,
      aspectRatio: p.aspectRatio,
      sceneCount: p.scenes.length,
      duration: getTotalTimelineDuration(
        p.scenes,
        p.globalMasterSpeed,
        p.exportSettings.finaleEnabled,
        p.exportSettings.finaleDuration
      ),
      updatedAt: p.updatedAt,
    }));
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readwrite");
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    });
  } catch {
    // ignore
  }
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(`${LS_FALLBACK_PREFIX}${id}`);
  }
}

export function getLastActiveProjectId(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(LS_ACTIVE_KEY);
}

export async function saveAssetBlob(assetId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, "readwrite");
    tx.objectStore(STORE_ASSETS).put(blob, assetId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

export async function loadAssetBlob(assetId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    const res = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, "readonly");
      const req = tx.objectStore(STORE_ASSETS).get(assetId);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    });
    return res ?? null;
  } catch {
    return null;
  }
}

export async function deleteAssetBlob(assetId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, "readwrite");
      tx.objectStore(STORE_ASSETS).delete(assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    });
  } catch {
    // ignore
  }
}

export async function saveRecoveryBackup(
  project: ReelForgeProject,
  reason: string
): Promise<string> {
  const backupId = `backup_${project.id}_${Date.now()}`;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, "readwrite");
      tx.objectStore(STORE_BACKUPS).put({
        backupId,
        projectId: project.id,
        reason,
        timestamp: Date.now(),
        snapshot: stripEphemeralUrls(project),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    });
  } catch {
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(
          "reelforge_last_recovery_backup",
          JSON.stringify({ backupId, reason, timestamp: Date.now(), snapshot: stripEphemeralUrls(project) })
        );
      } catch {
        // ignore quota errors
      }
    }
  }
  return backupId;
}
