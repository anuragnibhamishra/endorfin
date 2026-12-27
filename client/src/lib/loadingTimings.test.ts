import { describe, expect, it } from 'vitest';
import {
  LOADER_COLD_START_MS,
  LOADER_RETRY_MS,
  canHideLoader,
  shouldShowLoader,
} from './loadingTimings';

describe('loading timings', () => {
  it('shows after the delay', () => {
    expect(shouldShowLoader(249)).toBe(false);
    expect(shouldShowLoader(250)).toBe(true);
  });

  it('keeps a visible loader for at least 500 ms', () => {
    expect(canHideLoader(250, 749)).toBe(false);
    expect(canHideLoader(250, 750)).toBe(true);
  });

  it('uses the cold-start and retry thresholds', () => {
    expect(LOADER_COLD_START_MS).toBe(5000);
    expect(LOADER_RETRY_MS).toBe(25000);
  });
});
