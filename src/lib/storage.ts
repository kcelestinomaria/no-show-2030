// Small, safe wrappers around localStorage. Storage can be missing or blocked (private
// windows, strict privacy settings), so a failure just means the setting is not remembered.

export function readSetting(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSetting(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Not remembered this time; the setting still applies for this visit. */
  }
}
