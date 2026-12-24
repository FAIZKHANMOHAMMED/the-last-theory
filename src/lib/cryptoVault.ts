/**
 * Encrypted browser vault using Web Crypto API (AES-GCM 256-bit)
 * to keep user-supplied Gemini API keys and OAuth tokens obfuscated & encrypted at rest.
 * The ephemeral master key lives in sessionStorage by default (with optional persistent wrap).
 */

const VAULT_STORAGE_KEY = "reelforge_gemini_vault_v1";
const SESSION_KEY_NAME = "reelforge_vault_master_jwk";

interface VaultPayload {
  apiKey?: string;
  oauthToken?: string;
  accountEmail?: string;
  model: string;
  mode: "byo_key" | "oauth";
  savedAt: number;
}

interface EncryptedEnvelope {
  iv: string;
  cipher: string;
  persistKey?: string;
}

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let str = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    str += String.fromCharCode(bytes[i]);
  }
  return btoa(str);
}

function b64ToBuf(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getOrCreateKey(persistAcrossTabs: boolean): Promise<CryptoKey> {
  const existing =
    (typeof sessionStorage !== "undefined" && sessionStorage.getItem(SESSION_KEY_NAME)) ||
    (persistAcrossTabs && typeof localStorage !== "undefined"
      ? localStorage.getItem(`${SESSION_KEY_NAME}_p`)
      : null);

  if (existing) {
    const jwk = JSON.parse(existing) as JsonWebKey;
    return crypto.subtle.importKey("jwk", jwk, { name: "AES-GCM" }, true, [
      "encrypt",
      "decrypt",
    ]);
  }

  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
  const jwk = await crypto.subtle.exportKey("jwk", key);
  const serialized = JSON.stringify(jwk);
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.setItem(SESSION_KEY_NAME, serialized);
  }
  if (persistAcrossTabs && typeof localStorage !== "undefined") {
    localStorage.setItem(`${SESSION_KEY_NAME}_p`, serialized);
  }
  return key;
}

export async function saveGeminiVault(
  payload: VaultPayload,
  persistAcrossTabs = false
): Promise<void> {
  if (typeof crypto === "undefined" || !crypto.subtle) return;
  const key = await getOrCreateKey(persistAcrossTabs);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);

  const env: EncryptedEnvelope = {
    iv: bufToB64(iv),
    cipher: bufToB64(encrypted),
  };
  const store = persistAcrossTabs ? localStorage : sessionStorage;
  store.setItem(VAULT_STORAGE_KEY, JSON.stringify(env));
}

export async function loadGeminiVault(): Promise<VaultPayload | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  const raw =
    (typeof sessionStorage !== "undefined" && sessionStorage.getItem(VAULT_STORAGE_KEY)) ||
    (typeof localStorage !== "undefined" && localStorage.getItem(VAULT_STORAGE_KEY));
  if (!raw) return null;

  try {
    const env = JSON.parse(raw) as EncryptedEnvelope;
    const keySerialized =
      (typeof sessionStorage !== "undefined" && sessionStorage.getItem(SESSION_KEY_NAME)) ||
      (typeof localStorage !== "undefined" && localStorage.getItem(`${SESSION_KEY_NAME}_p`));
    if (!keySerialized) return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      JSON.parse(keySerialized) as JsonWebKey,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(b64ToBuf(env.iv)) },
      key,
      b64ToBuf(env.cipher)
    );
    return JSON.parse(new TextDecoder().decode(decrypted)) as VaultPayload;
  } catch {
    return null;
  }
}

export function clearGeminiVault(): void {
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem(VAULT_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_KEY_NAME);
  }
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(VAULT_STORAGE_KEY);
    localStorage.removeItem(`${SESSION_KEY_NAME}_p`);
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
