import "expo-sqlite/localStorage/install";
import { AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/**
 * Storage for the Supabase session, encrypted with AES-256-GCM.
 * The key lives in the Keychain (iOS) or Keystore (Android). The encrypted data lives in
 * SQLite because the secure store is not meant for values as large as a session.
 * Each value is bound to its storage key, so a value copied under another key fails to decrypt.
 */

const KEY_NAME = "astral.storage-key";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let keyPromise: Promise<AESEncryptionKey> | null = null;

function getKey(): Promise<AESEncryptionKey> {
  keyPromise ??= loadOrCreateKey().catch((error) => {
    keyPromise = null;
    throw error;
  });
  return keyPromise;
}

async function loadOrCreateKey(): Promise<AESEncryptionKey> {
  const saved = await SecureStore.getItemAsync(KEY_NAME);
  if (saved) return AESEncryptionKey.import(saved, "hex");
  const key = await AESEncryptionKey.generate(AESKeySize.AES256);
  await SecureStore.setItemAsync(KEY_NAME, await key.encoded("hex"));
  return key;
}

async function getItem(name: string): Promise<string | null> {
  const stored = localStorage.getItem(name);
  if (stored === null) return null;
  try {
    const sealed = AESSealedData.fromCombined(stored);
    const bytes = await aesDecryptAsync(sealed, await getKey(), { additionalData: encoder.encode(name) });
    return decoder.decode(bytes);
  } catch {
    // Unreadable: written before encryption, tampered with, or the key was lost (e.g. a
    // backup restored to a new phone). Drop it so the user simply signs in again.
    localStorage.removeItem(name);
    return null;
  }
}

async function setItem(name: string, value: string): Promise<void> {
  const sealed = await aesEncryptAsync(encoder.encode(value), await getKey(), {
    additionalData: encoder.encode(name),
  });
  localStorage.setItem(name, await sealed.combined("base64"));
}

async function removeItem(name: string): Promise<void> {
  localStorage.removeItem(name);
}

export const encryptedStorage = { getItem, setItem, removeItem };
