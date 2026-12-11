// Browsers can deny third-party storage inside the cabinet. Keep preferences for
// this document when persistence is unavailable rather than stopping the game.
const temporary = new Map<string, string>();

export const optionalStorage = {
  getItem(key: string): string | null {
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      return temporary.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      globalThis.localStorage.setItem(key, value);
    } catch {
      temporary.set(key, value);
    }
  },
  removeItem(key: string): void {
    temporary.delete(key);
    try {
      globalThis.localStorage.removeItem(key);
    } catch {
      // Storage is optional; there is no durable value to remove here.
    }
  },
};
