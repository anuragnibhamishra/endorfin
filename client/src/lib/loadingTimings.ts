export const LOADER_DELAY_MS = 250;
export const LOADER_MINIMUM_MS = 500;
export const LOADER_COLD_START_MS = 5000;
export const LOADER_RETRY_MS = 25000;

export function shouldShowLoader(elapsedMs: number): boolean {
  return elapsedMs >= LOADER_DELAY_MS;
}

export function canHideLoader(shownAtMs: number, elapsedMs: number): boolean {
  return elapsedMs - shownAtMs >= LOADER_MINIMUM_MS;
}
