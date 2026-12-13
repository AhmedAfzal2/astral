import * as SecureStore from "expo-secure-store";

/**
 * Remembers that a user is part way through resetting their password, so reopening the app
 * returns them to "Choose a new password" instead of signing them straight in.
 */

const FLAG_NAME = "astral.recovering-user";

export async function readRecoveringUserId(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(FLAG_NAME);
  } catch {
    return null;
  }
}

export async function saveRecoveringUserId(userId: string | null): Promise<void> {
  try {
    if (userId) await SecureStore.setItemAsync(FLAG_NAME, userId);
    else await SecureStore.deleteItemAsync(FLAG_NAME);
  } catch {
    // The in-memory state still applies for this run; only a restart would lose it.
  }
}
