import type { ReelForgeProject } from "@/types/studio";

/**
 * Shared in-memory server adapter for local development REST API hooks.
 * Swap with Supabase client calls when `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set.
 */
export const serverProjectStore = new Map<string, ReelForgeProject>();
