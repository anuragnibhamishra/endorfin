import type { AppData, Settings } from '../types';
import { createSampleData } from './sampleData';
import { appDataSchema, migrateLegacyData, parseBackup } from '../schemas';

export const STORAGE_KEY = 'endorfin:v1';
export const DATA_VERSION = 2;

export const DEFAULT_SETTINGS: Settings = { theme: 'dark', name: 'Guest' };

export function emptyData(): AppData {
  return {
    loans: [],
    payments: [],
    expenses: [],
    incomes: [],
    budgets: [],
    goals: [],
    savingEntries: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function readData(storage: Storage): AppData {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) {
    const sample = createSampleData();
    writeData(storage, sample);
    return sample;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new Error('Stored EndorFin data is not valid JSON.');
  }

  if (typeof decoded === 'object' && decoded !== null && 'version' in decoded) {
    const data = parseBackup(decoded);
    return appDataSchema.parse(data);
  }

  const migrated = migrateLegacyData(decoded);
  writeData(storage, migrated);
  return migrated;
}

export function writeData(storage: Storage, data: AppData): void {
  const validated = appDataSchema.parse(data);
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: DATA_VERSION, data: validated }));
}
