import Papa from 'papaparse';
import { detectDelimiter, detectEncoding, detectHeaderRow, stripBom } from '@endorfin/shared/import';

type ParseRequest = { requestId: number; bytes?: ArrayBuffer; warmup?: boolean };
type ParseResponse =
  | {
      requestId: number;
      ok: true;
      rows: string[][];
      delimiter: string;
      encoding: string;
      headerRow: number;
      warningCount: number;
    }
  | { requestId: number; ok: false; message: string };

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const { requestId, bytes, warmup } = event.data;
  if (warmup) {
    self.postMessage({
      requestId,
      ok: true,
      rows: [],
      delimiter: ',',
      encoding: 'utf-8',
      headerRow: 0,
      warningCount: 0,
    });
    return;
  }
  if (!bytes) {
    self.postMessage({ requestId, ok: false, message: 'No file data was received.' });
    return;
  }
  try {
    const data = new Uint8Array(bytes);
    const encoding = detectEncoding(data);
    const text = stripBom(new TextDecoder(encoding, { fatal: true }).decode(data));
    const delimiter = detectDelimiter(text);
    const parsed = Papa.parse<string[]>(text, {
      delimiter,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });
    const rows = parsed.data.map((row) => row.map((cell) => String(cell ?? '')));
    const warningCount = parsed.errors.length;
    if (rows.length > 50_000) {
      self.postMessage({
        requestId,
        ok: false,
        message: 'This file has too many lines to preview safely. Export a smaller date range as CSV.',
      } satisfies ParseResponse);
      return;
    }
    self.postMessage({
      requestId,
      ok: true,
      rows,
      delimiter,
      encoding,
      headerRow: detectHeaderRow(rows),
      warningCount,
    } satisfies ParseResponse);
  } catch {
    self.postMessage({
      requestId,
      ok: false,
      message: 'The file could not be decoded. Export it as UTF-8 CSV and try again.',
    } satisfies ParseResponse);
  }
};

export {};
