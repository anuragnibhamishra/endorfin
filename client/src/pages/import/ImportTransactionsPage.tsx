import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowLeft, ArrowRight, Check, Download, FileUp, LoaderCircle, RotateCcw, Upload } from 'lucide-react';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@endorfin/shared';
import { sniffColumnMapping } from '@endorfin/shared/import';
import type { ImportDateFormat } from '@endorfin/shared/import';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import type { CSSProperties } from 'react';
import { formatINR } from '../../lib/format';
import { ApiError, ApiImportRepository } from '../../repositories';
import type { ImportResult } from '../../repositories';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { readSavedMapping, writeSavedMapping } from './mappingStorage';
import { registerNavigationGuard } from '../../hooks/useBrowserRoute';
import { buildReviewRows, displayCell, refreshReviewStatuses, toImportRow } from './transform';
import type {
  AmountMode,
  ColumnMapping,
  ExistingTransaction,
  ImportFormatOptions,
  ReviewRow,
  ReviewStatus,
} from './transform';

type WizardStep = 'upload' | 'map' | 'review' | 'success';
type ReviewFilter = 'all' | 'ready' | 'needs-review' | 'duplicates' | 'errors';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5_000;
const MAX_REQUEST_BYTES = 2 * 1024 * 1024;
const DATE_FORMATS: ImportDateFormat[] = [
  'dd/mm/yyyy',
  'dd-mm-yyyy',
  'dd/mm/yy',
  'dd MMM yyyy',
  'yyyy-mm-dd',
  'mm/dd/yyyy',
];
const INITIAL_MAPPING: ColumnMapping = {
  date: null,
  description: null,
  amountMode: 'signed',
  amount: null,
  debit: null,
  credit: null,
  transactionType: null,
  reference: null,
  category: null,
  paymentMethod: null,
};
const INITIAL_FORMATS: ImportFormatOptions = {
  dateFormat: 'dd/mm/yyyy',
  decimalSeparator: '.',
  thousandsSeparator: ',',
  signConvention: 'negative-expense',
  defaultCategory: 'Others',
  defaultPaymentMethod: 'UPI',
};
const STEP_LABELS = ['Upload', 'Map columns', 'Review and import'] as const;
const STATUS_LABELS: Record<ReviewStatus, string> = {
  ready: 'Ready',
  warning: 'Warning',
  error: 'Error',
  'already imported': 'Already imported',
  'possible duplicate': 'Possible duplicate',
};

interface ParseWorkerResponse {
  requestId: number;
  ok: boolean;
  rows?: string[][];
  delimiter?: string;
  encoding?: string;
  headerRow?: number;
  warningCount?: number;
  message?: string;
}

function inputClass() {
  return 'h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-pink-500 focus:outline-none focus:ring-1 focus:ring-pink-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';
}

function formatBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mappingFromSuggestions(suggestions: Record<string, number | undefined>): ColumnMapping {
  const debit = suggestions.debit ?? null;
  const credit = suggestions.credit ?? null;
  const amount = suggestions.amount ?? null;
  const transactionType = suggestions.type ?? null;
  const amountMode: AmountMode =
    debit !== null && credit !== null
      ? 'debit-credit'
      : amount !== null && transactionType !== null
        ? 'amount-type'
        : 'signed';
  return {
    date: suggestions.date ?? null,
    description: suggestions.description ?? null,
    amountMode,
    amount,
    debit,
    credit,
    transactionType,
    reference: suggestions.reference ?? null,
    category: suggestions.category ?? null,
    paymentMethod: suggestions.paymentMethod ?? null,
  };
}

function MappingSelect({
  label,
  value,
  headers,
  onChange,
}: {
  label: string;
  value: number | null;
  headers: string[];
  onChange: (value: number | null) => void;
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <select
        aria-label={label}
        className={inputClass()}
        value={value === null ? '' : String(value)}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
      >
        <option value="">Ignore</option>
        {headers.map((header, index) => (
          <option value={index} key={`${index}-${header}`}>
            {index + 1}. {displayCell(header) || `Column ${index + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function countStatus(rows: ReviewRow[], status: ReviewStatus) {
  return rows.filter((row) => row.status === status).length;
}

function setRowCategory(row: ReviewRow, category: (typeof EXPENSE_CATEGORIES)[number]): ReviewRow {
  const warnings = row.warnings.filter((warning) => warning !== 'Missing category');
  const status: ReviewStatus = row.errors.length
    ? 'error'
    : row.status === 'already imported' || row.status === 'possible duplicate'
      ? row.status
      : warnings.length
        ? 'warning'
        : 'ready';
  return {
    ...row,
    category,
    categorySuggested: false,
    needsCategoryReview: false,
    warnings,
    status,
  };
}

function latestTransactions(
  expenses: ReturnType<typeof useStore>['data']['expenses'],
  incomes: ReturnType<typeof useStore>['data']['incomes'],
): ExistingTransaction[] {
  return [
    ...expenses.map((expense) => ({
      date: expense.date,
      amountPaise: expense.amount,
      type: 'expense' as const,
    })),
    ...incomes.map((income) => ({
      date: income.date,
      amountPaise: income.amount,
      type: 'income' as const,
    })),
  ];
}

export function preloadImportWorker(): Promise<void> {
  const worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = () => {
      worker.terminate();
      resolve();
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error('The local CSV parser worker could not be prepared.'));
    };
    worker.postMessage({ requestId: 0, warmup: true });
  });
}

function formatPaiseBigInt(paise: bigint): string {
  const locale = document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN';
  const negative = paise < 0n;
  const magnitude = negative ? -paise : paise;
  const rupees = magnitude / 100n;
  const cents = String(magnitude % 100n).padStart(2, '0');
  const formattedRupees = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(rupees);
  return `${negative ? '−' : ''}₹${formattedRupees}.${cents}`;
}

function sampleCsv(): string {
  return [
    'Date,Description,Amount,Dr/Cr,Category,Payment method,Reference',
    '14/03/2026,Synthetic grocery purchase,1250.00,Dr,Food,UPI,SAMPLE-001',
    '15/03/2026,Synthetic freelance payment,25000.00,Cr,,Bank transfer,SAMPLE-002',
    '',
  ].join('\r\n');
}

export function ImportTransactionsPage() {
  const { data } = useStore();
  const { user } = useAuth();
  const confirm = useConfirm();
  const notify = useToast();
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const reviewScrollRef = useRef<HTMLDivElement>(null);
  const pendingImportIdRef = useRef<string | null>(null);
  const lastFingerprintSignatureRef = useRef('');
  const [step, setStep] = useState<WizardStep>('upload');
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [footerRows, setFooterRows] = useState(0);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [delimiter, setDelimiter] = useState('');
  const [encoding, setEncoding] = useState('');
  const [parseWarningCount, setParseWarningCount] = useState(0);
  const [parseBusy, setParseBusy] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [mapping, setMapping] = useState<ColumnMapping>(INITIAL_MAPPING);
  const [formats, setFormats] = useState<ImportFormatOptions>(INITIAL_FORMATS);
  const [savedMapping, setSavedMapping] = useState<ColumnMapping | null>(null);
  const [mappingMessage, setMappingMessage] = useState('');
  const [mappingErrors, setMappingErrors] = useState<string[]>([]);
  const [livePreviewRows, setLivePreviewRows] = useState<ReviewRow[]>([]);
  const [reviewRows, setReviewRows] = useState<ReviewRow[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [bulkCategory, setBulkCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>('Others');
  const [errorMessage, setErrorMessage] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoDone, setUndoDone] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [result, setResult] = useState<ImportResult | null>(null);

  const headers = useMemo(() => rawRows[headerRow] ?? [], [headerRow, rawRows]);
  const dataRows = useMemo(() => {
    const end = Math.max(headerRow + 1, rawRows.length - footerRows);
    return rawRows.slice(headerRow + 1, end);
  }, [footerRows, headerRow, rawRows]);
  const rowLimitExceeded = dataRows.length > MAX_ROWS;
  const hasRequiredMapping =
    mapping.date !== null &&
    mapping.description !== null &&
    (mapping.amountMode === 'signed'
      ? mapping.amount !== null
      : mapping.amountMode === 'debit-credit'
        ? mapping.debit !== null && mapping.credit !== null
        : mapping.amount !== null && mapping.transactionType !== null);
  const history = useMemo(
    () => data.expenses.map((expense) => ({ description: expense.description, category: expense.category })),
    [data.expenses],
  );
  const knownFingerprints = useMemo(
    () =>
      new Set(
        [...data.expenses, ...data.incomes]
          .map((record) => record.importFingerprint)
          .filter((value): value is string => !!value),
      ),
    [data.expenses, data.incomes],
  );
  const existingTransactions = useMemo(
    () => latestTransactions(data.expenses, data.incomes),
    [data.expenses, data.incomes],
  );
  const selectedRows = useMemo(() => reviewRows.filter((row) => row.selected && row.status !== 'error'), [reviewRows]);
  const hasSelectedErrors = reviewRows.some((row) => row.selected && row.status === 'error');
  const selectedIncome = selectedRows
    .filter((row) => row.type === 'income')
    .reduce((sum, row) => sum + BigInt(row.amountPaise ?? 0), 0n);
  const selectedExpense = selectedRows
    .filter((row) => row.type === 'expense')
    .reduce((sum, row) => sum + BigInt(row.amountPaise ?? 0), 0n);
  const selectedDates = selectedRows.map((row) => row.date).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
  const dateRange =
    selectedDates.length > 0
      ? `${selectedDates.reduce((min, date) => (date < min ? date : min), selectedDates[0])} – ${selectedDates.reduce((max, date) => (date > max ? date : max), selectedDates[0])}`
      : '—';
  const hasPendingRows = rawRows.length > 0 && result === null;

  const visibleRows = useMemo(() => {
    switch (reviewFilter) {
      case 'ready':
        return reviewRows.filter((row) => row.status === 'ready');
      case 'needs-review':
        return reviewRows.filter((row) => row.status === 'warning' || row.needsCategoryReview);
      case 'duplicates':
        return reviewRows.filter((row) => row.status === 'already imported' || row.status === 'possible duplicate');
      case 'errors':
        return reviewRows.filter((row) => row.status === 'error');
      default:
        return reviewRows;
    }
  }, [reviewFilter, reviewRows]);
  const virtualizer = useVirtualizer({
    count: visibleRows.length,
    getScrollElement: () => reviewScrollRef.current,
    estimateSize: () => 64,
    overscan: 8,
  });
  const shouldVirtualize = reviewRows.length > 200;
  const virtualItems = shouldVirtualize ? virtualizer.getVirtualItems() : [];

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    const updateOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    if (!rawRows.length) return;
    let active = true;
    setMapping(mappingFromSuggestions(sniffColumnMapping(rawRows, headerRow)));
    setSavedMapping(null);
    setMappingMessage('');
    if (!user?.id) return;
    void readSavedMapping(user.id, headers)
      .then((saved) => {
        if (active) setSavedMapping(saved);
      })
      .catch(() => {
        if (active) setMappingMessage('Could not read the saved mapping. You can map the columns again.');
      });
    return () => {
      active = false;
    };
  }, [headers, headerRow, rawRows, user?.id]);

  useEffect(() => {
    if (step === 'map') {
      setMappingErrors([]);
      setMappingMessage('');
    }
  }, [formats, step]);

  useEffect(() => {
    if (!hasRequiredMapping || !dataRows.length || rowLimitExceeded) {
      setLivePreviewRows([]);
      return;
    }
    let active = true;
    void buildReviewRows(
      dataRows.slice(0, 5),
      mapping,
      formats,
      history,
      knownFingerprints,
      existingTransactions,
      new Date().toISOString().slice(0, 10),
    )
      .then((rows) => {
        if (active) setLivePreviewRows(rows);
      })
      .catch(() => {
        if (active) setMappingMessage('Local duplicate checking is unavailable in this browser.');
      });
    return () => {
      active = false;
    };
  }, [
    dataRows,
    existingTransactions,
    formats,
    hasRequiredMapping,
    history,
    knownFingerprints,
    mapping,
    rowLimitExceeded,
  ]);

  useEffect(() => {
    if (step !== 'review' || !reviewRows.length) return;
    const signature = JSON.stringify(
      reviewRows.map((row) => [row.id, row.date, row.amountPaise, row.description, row.externalRef]),
    );
    if (signature === lastFingerprintSignatureRef.current) return;
    lastFingerprintSignatureRef.current = signature;
    let active = true;
    void refreshReviewStatuses(reviewRows, knownFingerprints, existingTransactions).then((rows) => {
      if (active && signature === lastFingerprintSignatureRef.current) setReviewRows(rows);
    });
    return () => {
      active = false;
    };
  }, [existingTransactions, knownFingerprints, reviewRows, step]);

  useEffect(() => {
    if (!hasPendingRows) return;
    const unregisterNavigationGuard = registerNavigationGuard(() =>
      window.confirm('Your parsed transactions have not been imported. Leave this page and discard them?'),
    );
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      unregisterNavigationGuard();
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [hasPendingRows]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
    },
    [],
  );

  function resetParsedFile() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setParseBusy(false);
    setRawRows([]);
    setFileSize(null);
    setDelimiter('');
    setEncoding('');
    setFooterRows(0);
    setParseWarningCount(0);
    setMappingErrors([]);
    setLivePreviewRows([]);
    setReviewRows([]);
    setResult(null);
    setUndoDone(false);
    pendingImportIdRef.current = null;
  }

  async function parseFile(file: File) {
    resetParsedFile();
    setErrorMessage('');
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !['csv', 'tsv', 'txt'].includes(extension)) {
      setErrorMessage(
        'Export your statement from net banking as CSV, TSV, or text. Excel and PDF files are not supported.',
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage('This file is larger than 5 MB. Export a smaller date range as CSV.');
      return;
    }
    if (file.size === 0) {
      setErrorMessage('The selected file is empty. Choose a CSV with transaction rows.');
      return;
    }

    setFileSize(file.size);
    setParseBusy(true);
    const requestId = ++requestIdRef.current;
    let worker: Worker;
    try {
      worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      setParseBusy(false);
      setErrorMessage(
        'The local CSV parser could not start. Check that browser workers are allowed by your security settings.',
      );
      return;
    }
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<ParseWorkerResponse>) => {
      if (event.data.requestId !== requestId) return;
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      setParseBusy(false);
      if (!event.data.ok || !event.data.rows?.length) {
        setErrorMessage(event.data.message ?? 'No rows were found. Export the statement as CSV and try again.');
        return;
      }
      setRawRows(event.data.rows);
      setHeaderRow(event.data.headerRow ?? 0);
      setDelimiter(event.data.delimiter ?? ',');
      setEncoding(event.data.encoding ?? 'utf-8');
      setParseWarningCount(event.data.warningCount ?? 0);
      setAnnouncement(`Parsed ${event.data.rows.length} non-empty rows in the browser.`);
    };
    worker.onerror = () => {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      setParseBusy(false);
      setErrorMessage('The file could not be parsed. Check the CSV format and try again.');
    };
    try {
      const bytes = await file.arrayBuffer();
      if (workerRef.current !== worker) return;
      worker.postMessage({ requestId, bytes }, [bytes]);
    } catch {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      setParseBusy(false);
      setErrorMessage('The file could not be read in this browser.');
    }
  }

  function downloadSample() {
    const url = URL.createObjectURL(new Blob([sampleCsv()], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'endorfin-sample-transactions.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function updateMapping(field: keyof ColumnMapping, value: number | null) {
    pendingImportIdRef.current = null;
    setMapping((current) => ({ ...current, [field]: value }));
    setMappingErrors([]);
    setMappingMessage('');
  }

  function updateAmountMode(mode: AmountMode) {
    pendingImportIdRef.current = null;
    setMapping((current) => ({ ...current, amountMode: mode }));
    setMappingErrors([]);
    setMappingMessage('');
  }

  function mappingIssueList(rows: ReviewRow[]): string[] {
    const dateErrors = rows.filter((row) => row.errors.includes('Unparseable date')).length;
    const amountErrors = rows.filter((row) => row.errors.includes('Unparseable amount')).length;
    const descriptionErrors = rows.filter((row) => row.errors.includes('Empty description')).length;
    const issues: string[] = [];
    if (dateErrors) issues.push(`${dateErrors} rows have dates that do not match ${formats.dateFormat}.`);
    if (amountErrors) issues.push(`${amountErrors} rows have amounts that could not be parsed.`);
    if (descriptionErrors) issues.push(`${descriptionErrors} rows have an empty description.`);
    return issues;
  }

  async function goToReview(continueWithErrors = false) {
    setErrorMessage('');
    setMappingMessage('');
    if (!hasRequiredMapping) {
      setMappingMessage('Map Date, Description, and the required amount column mode before continuing.');
      return;
    }
    if (rowLimitExceeded) {
      setMappingMessage('This file has more than 5,000 data rows. Export a smaller date range.');
      return;
    }
    let rows: ReviewRow[];
    try {
      rows = await buildReviewRows(
        dataRows,
        mapping,
        formats,
        history,
        knownFingerprints,
        existingTransactions,
        new Date().toISOString().slice(0, 10),
      );
    } catch {
      setMappingMessage('Local duplicate checking is unavailable in this browser.');
      return;
    }
    const issues = mappingIssueList(rows);
    if (issues.length && !continueWithErrors) {
      setReviewRows(rows);
      setMappingErrors(issues);
      return;
    }
    setReviewRows(rows);
    setReviewFilter('all');
    setMappingErrors([]);
    setStep('review');
  }

  async function saveMapping() {
    if (!user?.id) return;
    try {
      await writeSavedMapping(user.id, headers, mapping);
      setMappingMessage('Column choices saved on this device for your account.');
      notify('Column mapping saved on this device.');
    } catch {
      setMappingMessage('The mapping could not be saved in this browser. You can continue without saving it.');
    }
  }

  function applySavedMapping() {
    if (!savedMapping) return;
    setMapping(savedMapping);
    setMappingMessage('Saved column choices applied.');
    setMappingErrors([]);
  }

  function updateRow(id: number, patch: Partial<ReviewRow>) {
    pendingImportIdRef.current = null;
    setReviewRows((rows) =>
      rows.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.description !== undefined) {
          const description = patch.description;
          next.errors = row.errors.filter((issue) => issue !== 'Empty description');
          if (!description.trim()) next.errors = [...next.errors, 'Empty description'];
          next.status = next.errors.length ? 'error' : row.status;
        }
        return next;
      }),
    );
  }

  function setSelected(ids: Set<number>, selected: boolean) {
    pendingImportIdRef.current = null;
    setReviewRows((rows) =>
      rows.map((row) => (ids.has(row.id) && row.status !== 'error' ? { ...row, selected } : row)),
    );
  }

  function updateCategory(id: number, category: (typeof EXPENSE_CATEGORIES)[number]) {
    pendingImportIdRef.current = null;
    setReviewRows((rows) => rows.map((row) => (row.id === id ? setRowCategory(row, category) : row)));
  }

  async function importSelected() {
    if (!isOnline || selectedRows.length === 0 || hasSelectedErrors) return;
    const accepted = await confirm({
      title: 'Confirm transaction import',
      message: `Import ${selectedRows.length} selected rows? The raw file is not sent or stored.`,
      confirmLabel: 'Import selected rows',
    });
    if (!accepted) return;

    let rows;
    try {
      rows = selectedRows.map(toImportRow);
    } catch {
      setErrorMessage('One or more selected rows need correction before they can be imported.');
      return;
    }
    const importId = pendingImportIdRef.current ?? crypto.randomUUID();
    const body = JSON.stringify({ importId, rows });
    if (new TextEncoder().encode(body).byteLength > MAX_REQUEST_BYTES) {
      setErrorMessage(
        'The selected rows exceed the 2 MB import request limit. Select fewer rows or shorten descriptions.',
      );
      return;
    }
    pendingImportIdRef.current = importId;
    setIsSubmitting(true);
    setErrorMessage('');
    setAnnouncement('Checking for existing transactions and importing the confirmed rows.');
    try {
      const dates = rows.map((row) => row.date).sort();
      const existing = await new ApiImportRepository().existing(dates[0], dates[dates.length - 1]);
      const exactMatches = selectedRows.filter(
        (row) => row.fingerprint && existing.fingerprints.includes(row.fingerprint),
      ).length;
      const imported = await new ApiImportRepository().create(importId, rows);
      setResult(imported);
      setStep('success');
      setAnnouncement(
        `Import complete. ${imported.insertedCount} rows imported and ${imported.skippedCount} skipped. ${exactMatches} exact matches were already on file.`,
      );
      pendingImportIdRef.current = null;
      await queryClient.invalidateQueries({ queryKey: ['app-data'] });
      notify('Transactions imported.');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'The import could not be completed. Your rows were not queued; check your connection and try again.',
      );
      setAnnouncement('Import failed. No rows were added to the offline outbox.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function undoImport() {
    if (!result || !isOnline) return;
    const accepted = await confirm({
      title: 'Undo this import?',
      message: `Delete the ${result.insertedCount} transactions created by this import?`,
      confirmLabel: 'Undo import',
    });
    if (!accepted) return;
    setIsUndoing(true);
    setErrorMessage('');
    try {
      await new ApiImportRepository().undo(result.importId);
      await queryClient.invalidateQueries({ queryKey: ['app-data'] });
      setUndoDone(true);
      notify('Import undone.');
      setAnnouncement('Import undone. Its transactions have been removed.');
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'The import could not be undone. Try again online.');
    } finally {
      setIsUndoing(false);
    }
  }

  function importAnother() {
    resetParsedFile();
    setMapping(INITIAL_MAPPING);
    setFormats(INITIAL_FORMATS);
    setMappingMessage('');
    setErrorMessage('');
    setAnnouncement('');
    setStep('upload');
  }

  function renderReviewRow(row: ReviewRow, index: number, virtualStyle?: CSSProperties) {
    const rowIndex = reviewRows.findIndex((item) => item.id === row.id) + 1;
    const statusText = [STATUS_LABELS[row.status], ...row.errors, ...row.warnings].join('. ');
    return (
      <div
        role="row"
        aria-rowindex={index + 2}
        key={row.id}
        style={virtualStyle}
        className="grid min-w-[1100px] grid-cols-[48px_112px_minmax(240px,2fr)_150px_92px_120px_190px] border-b border-neutral-200 text-sm dark:border-neutral-800"
      >
        <div role="cell" className="flex items-center justify-center px-2 py-2">
          <input
            type="checkbox"
            aria-label={`Include row ${rowIndex}`}
            checked={row.selected}
            disabled={row.status === 'error'}
            onChange={(event) => updateRow(row.id, { selected: event.target.checked })}
            className="h-4 w-4 accent-pink-600"
          />
        </div>
        <div role="cell" className="sticky left-0 z-[1] flex items-center bg-white px-2 py-2 dark:bg-neutral-900">
          {displayCell(row.date)}
        </div>
        <div role="cell" className="flex items-center px-2 py-2">
          <input
            aria-label={`Description for row ${rowIndex}`}
            value={row.description}
            maxLength={200}
            onChange={(event) =>
              updateRow(row.id, {
                description: event.target.value.replace(/\p{Cc}/gu, ' ').slice(0, 200),
              })
            }
            className={inputClass()}
          />
        </div>
        <div role="cell" className="flex items-center gap-1 px-2 py-2">
          {row.type === 'expense' ? (
            <select
              aria-label={`Category for row ${rowIndex}`}
              className={inputClass()}
              value={row.category}
              onChange={(event) => updateCategory(row.id, event.target.value as (typeof EXPENSE_CATEGORIES)[number])}
            >
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          ) : (
            <span>Income</span>
          )}
          {row.categorySuggested && <span className="text-xs text-pink-700 dark:text-pink-300">Suggested</span>}
        </div>
        <div role="cell" className="flex items-center px-2 py-2">
          {row.type === 'income' ? 'Income' : 'Expense'}
        </div>
        <div role="cell" className="flex items-center justify-end px-2 py-2 tabular-nums">
          {row.amountPaise === null ? '—' : formatINR(row.amountPaise)}
        </div>
        <div role="cell" className="flex items-center px-2 py-2">
          <span>
            {statusText}
            {row.needsCategoryReview ? ' Needs review' : ''}
          </span>
        </div>
      </div>
    );
  }

  const stepsVisible = step !== 'success';

  return (
    <div>
      <header className="mb-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight text-neutral-900 focus:outline-none dark:text-neutral-100"
        >
          {step === 'success' ? 'Import complete' : 'Import transactions'}
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Import income and expenses from a bank statement CSV.
        </p>
      </header>
      <div className="mx-auto max-w-6xl space-y-5">
        {stepsVisible && (
          <ol aria-label="CSV import steps" className="grid grid-cols-3 gap-2">
            {STEP_LABELS.map((label, index) => {
              const activeIndex = ['upload', 'map', 'review'].indexOf(step);
              const active = activeIndex === index;
              const complete = activeIndex > index;
              return (
                <li
                  key={label}
                  aria-current={active ? 'step' : undefined}
                  className={`rounded-md border px-3 py-2 text-center text-sm ${
                    active
                      ? 'border-pink-500 bg-pink-50 font-semibold text-pink-800 dark:bg-pink-500/10 dark:text-pink-200'
                      : complete
                        ? 'border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300'
                        : 'border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400'
                  }`}
                >
                  <span className="mr-1">{complete ? '✓' : `${index + 1}.`}</span>
                  {label}
                </li>
              );
            })}
          </ol>
        )}

        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        {errorMessage && (
          <p
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
          >
            {errorMessage}
          </p>
        )}

        {step === 'upload' && (
          <Card className="space-y-5 p-4 sm:p-6">
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDropActive(true);
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDropActive(false);
                const file = event.dataTransfer.files[0];
                if (file) void parseFile(file);
              }}
              className={`rounded-lg border-2 border-dashed p-6 text-center sm:p-10 ${
                dropActive
                  ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10'
                  : 'border-neutral-300 dark:border-neutral-700'
              }`}
            >
              <FileUp className="mx-auto mb-3 text-pink-600 dark:text-pink-400" size={28} aria-hidden="true" />
              <p className="font-medium">Drop a CSV, TSV, or text statement here</p>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                Maximum 5 MB. Your file is read and parsed in this browser.
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                className="sr-only"
                aria-label="Choose a CSV, TSV, or text file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void parseFile(file);
                  event.target.value = '';
                }}
              />
              <Button
                variant="primary"
                className="mt-4"
                icon={<Upload size={16} aria-hidden="true" />}
                onClick={() => inputRef.current?.click()}
                disabled={parseBusy}
              >
                Choose file
              </Button>
            </div>
            {parseBusy && (
              <p role="status" className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Parsing locally…
              </p>
            )}
            {fileSize !== null && rawRows.length > 0 && (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-neutral-500">File size</dt>
                    <dd>{formatBytes(fileSize)}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Delimiter</dt>
                    <dd>{delimiter === '\t' ? 'Tab' : delimiter}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Encoding</dt>
                    <dd>{encoding}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Data rows</dt>
                    <dd>{dataRows.length}</dd>
                  </div>
                </dl>
                <div>
                  <h2 className="mb-2 text-sm font-semibold">Choose the header row</h2>
                  <p className="mb-2 text-xs text-neutral-500 dark:text-neutral-400">
                    Select the row containing column names. Account details above it will be ignored.
                  </p>
                  <div className="max-h-64 overflow-auto rounded-md border border-neutral-200 dark:border-neutral-800">
                    {rawRows.slice(Math.max(0, headerRow - 4), Math.max(0, headerRow - 4) + 10).map((row, index) => {
                      const rowIndex = Math.max(0, headerRow - 4) + index;
                      return (
                        <label
                          key={rowIndex}
                          className={`flex cursor-pointer items-start gap-3 border-b border-neutral-100 p-2 text-sm last:border-b-0 dark:border-neutral-800 ${
                            rowIndex === headerRow ? 'bg-pink-50 dark:bg-pink-500/10' : ''
                          }`}
                        >
                          <input
                            type="radio"
                            name="csv-header-row"
                            aria-label={`Use row ${rowIndex + 1} as the header`}
                            checked={rowIndex === headerRow}
                            onChange={() => {
                              setHeaderRow(rowIndex);
                              setMappingErrors([]);
                            }}
                            className="mt-1 accent-pink-600"
                          />
                          <span className="w-12 shrink-0 text-xs text-neutral-500">Row {rowIndex + 1}</span>
                          <span className="min-w-0 break-all">
                            {row
                              .slice(0, 8)
                              .map((value) => displayCell(value))
                              .join(' | ')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <label className="block max-w-xs space-y-1.5 text-sm font-medium">
                  <span>Footer rows to skip</span>
                  <input
                    type="number"
                    min={0}
                    max={rawRows.length - headerRow - 1}
                    value={footerRows}
                    onChange={(event) => setFooterRows(Math.max(0, Number(event.target.value) || 0))}
                    className={inputClass()}
                  />
                </label>
                {parseWarningCount > 0 && (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    {parseWarningCount} formatting issues were detected; review the rows before importing.
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <Button icon={<Download size={15} />} onClick={downloadSample}>
                Download sample CSV
              </Button>
              {fileSize !== null && rawRows.length > 0 && (
                <Button
                  variant="primary"
                  icon={<ArrowRight size={16} />}
                  disabled={parseBusy || dataRows.length === 0 || rowLimitExceeded}
                  onClick={() => setStep('map')}
                >
                  Map columns
                </Button>
              )}
            </div>
            {rowLimitExceeded && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                This file contains more than 5,000 data rows. Export a smaller date range.
              </p>
            )}
          </Card>
        )}

        {step === 'map' && (
          <Card className="space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Map statement columns</h2>
                <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                  Choose which column provides each field. Unused columns, such as Balance, can stay ignored.
                </p>
              </div>
              {savedMapping && <Button onClick={applySavedMapping}>Use saved mapping</Button>}
            </div>
            {mappingMessage && (
              <p role="status" className="text-sm text-neutral-600 dark:text-neutral-300">
                {mappingMessage}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <MappingSelect
                label="Date column (required)"
                value={mapping.date}
                headers={headers}
                onChange={(value) => updateMapping('date', value)}
              />
              <MappingSelect
                label="Description column (required)"
                value={mapping.description}
                headers={headers}
                onChange={(value) => updateMapping('description', value)}
              />
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Amount format (required)</span>
                <select
                  aria-label="Amount format"
                  className={inputClass()}
                  value={mapping.amountMode}
                  onChange={(event) => updateAmountMode(event.target.value as AmountMode)}
                >
                  <option value="signed">One signed amount column</option>
                  <option value="debit-credit">Separate Debit and Credit columns</option>
                  <option value="amount-type">Amount plus Dr/Cr type column</option>
                </select>
              </label>
              {mapping.amountMode === 'signed' && (
                <MappingSelect
                  label="Signed amount column"
                  value={mapping.amount}
                  headers={headers}
                  onChange={(value) => updateMapping('amount', value)}
                />
              )}
              {mapping.amountMode === 'debit-credit' && (
                <>
                  <MappingSelect
                    label="Debit column"
                    value={mapping.debit}
                    headers={headers}
                    onChange={(value) => updateMapping('debit', value)}
                  />
                  <MappingSelect
                    label="Credit column"
                    value={mapping.credit}
                    headers={headers}
                    onChange={(value) => updateMapping('credit', value)}
                  />
                </>
              )}
              {mapping.amountMode === 'amount-type' && (
                <>
                  <MappingSelect
                    label="Amount column"
                    value={mapping.amount}
                    headers={headers}
                    onChange={(value) => updateMapping('amount', value)}
                  />
                  <MappingSelect
                    label="Dr/Cr type column"
                    value={mapping.transactionType}
                    headers={headers}
                    onChange={(value) => updateMapping('transactionType', value)}
                  />
                </>
              )}
              <MappingSelect
                label="Reference / UTR (optional)"
                value={mapping.reference}
                headers={headers}
                onChange={(value) => updateMapping('reference', value)}
              />
              <MappingSelect
                label="Category (optional)"
                value={mapping.category}
                headers={headers}
                onChange={(value) => updateMapping('category', value)}
              />
              <MappingSelect
                label="Payment method (optional)"
                value={mapping.paymentMethod}
                headers={headers}
                onChange={(value) => updateMapping('paymentMethod', value)}
              />
            </div>

            <div className="grid gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Date format</span>
                <select
                  aria-label="Date format"
                  className={inputClass()}
                  value={formats.dateFormat}
                  onChange={(event) =>
                    setFormats((current) => ({ ...current, dateFormat: event.target.value as ImportDateFormat }))
                  }
                >
                  {DATE_FORMATS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Decimal separator</span>
                <select
                  aria-label="Decimal separator"
                  className={inputClass()}
                  value={formats.decimalSeparator}
                  onChange={(event) =>
                    setFormats((current) => ({ ...current, decimalSeparator: event.target.value as '.' | ',' }))
                  }
                >
                  <option value=".">Period (.)</option>
                  <option value=",">Comma (,)</option>
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Thousands separator</span>
                <select
                  aria-label="Thousands separator"
                  className={inputClass()}
                  value={formats.thousandsSeparator}
                  onChange={(event) =>
                    setFormats((current) => ({
                      ...current,
                      thousandsSeparator: event.target.value as ',' | '.' | ' ' | 'none',
                    }))
                  }
                >
                  <option value=",">Comma, including Indian grouping</option>
                  <option value=".">Period</option>
                  <option value=" ">Space</option>
                  <option value="none">None</option>
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Signed amount convention</span>
                <select
                  aria-label="Signed amount convention"
                  className={inputClass()}
                  value={formats.signConvention}
                  onChange={(event) =>
                    setFormats((current) => ({
                      ...current,
                      signConvention: event.target.value as ImportFormatOptions['signConvention'],
                    }))
                  }
                >
                  <option value="negative-expense">Negative is expense; positive is income</option>
                  <option value="positive-expense">Positive is expense; negative is income</option>
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Default category</span>
                <select
                  aria-label="Default category"
                  className={inputClass()}
                  value={formats.defaultCategory}
                  onChange={(event) =>
                    setFormats((current) => ({
                      ...current,
                      defaultCategory: event.target.value as ImportFormatOptions['defaultCategory'],
                    }))
                  }
                >
                  {EXPENSE_CATEGORIES.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Default payment method</span>
                <select
                  aria-label="Default payment method"
                  className={inputClass()}
                  value={formats.defaultPaymentMethod}
                  onChange={(event) =>
                    setFormats((current) => ({
                      ...current,
                      defaultPaymentMethod: event.target.value as ImportFormatOptions['defaultPaymentMethod'],
                    }))
                  }
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method}>{method}</option>
                  ))}
                </select>
              </label>
            </div>

            {livePreviewRows.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-neutral-200 dark:border-neutral-800">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <caption className="p-3 text-left font-semibold">
                    Live preview — first {livePreviewRows.length} rows
                  </caption>
                  <thead className="bg-neutral-50 text-xs dark:bg-neutral-800">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Description</th>
                      <th className="p-2">Type</th>
                      <th className="p-2 text-right">Amount</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {livePreviewRows.map((row) => (
                      <tr key={row.id} className="border-t border-neutral-100 dark:border-neutral-800">
                        <td className="p-2">{displayCell(row.date)}</td>
                        <td className="p-2">{displayCell(row.description)}</td>
                        <td className="p-2">{row.type}</td>
                        <td className="p-2 text-right">
                          {row.amountPaise === null ? '—' : formatINR(row.amountPaise)}
                        </td>
                        <td className="p-2">{STATUS_LABELS[row.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {mappingErrors.length > 0 && (
              <div
                role="alert"
                className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              >
                {mappingErrors.map((message) => (
                  <p key={message}>{message}</p>
                ))}
                <p>Correct the formats, or continue to review and exclude invalid rows.</p>
                <Button variant="secondary" onClick={() => void goToReview(true)}>
                  Review rows with errors
                </Button>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <Button icon={<ArrowLeft size={16} />} onClick={() => setStep('upload')}>
                Back
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void saveMapping()} disabled={!user?.id}>
                  Save column mapping
                </Button>
                <Button
                  variant="primary"
                  icon={<ArrowRight size={16} />}
                  disabled={!hasRequiredMapping || dataRows.length === 0 || rowLimitExceeded}
                  onClick={() => void goToReview()}
                >
                  Review rows
                </Button>
              </div>
            </div>
          </Card>
        )}

        {step === 'review' && (
          <div className="space-y-4">
            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Review and import</h2>
                  <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                    Review statuses and selections. No file contents have been sent to the server.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setSelected(new Set(selectedRows.map((row) => row.id)), false)}>
                    Exclude selected
                  </Button>
                  <Button
                    onClick={() =>
                      setSelected(
                        new Set(
                          reviewRows.filter((row) => !row.selected && row.status !== 'error').map((row) => row.id),
                        ),
                        true,
                      )
                    }
                  >
                    Include eligible rows
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-7">
                <div>
                  <p className="text-neutral-500">Selected rows</p>
                  <p className="font-semibold">{selectedRows.length}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Income</p>
                  <p className="font-semibold">{formatPaiseBigInt(selectedIncome)}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Expense</p>
                  <p className="font-semibold">{formatPaiseBigInt(selectedExpense)}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Net</p>
                  <p className="font-semibold">{formatPaiseBigInt(selectedIncome - selectedExpense)}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Date range</p>
                  <p className="font-semibold">{dateRange}</p>
                </div>
                <div>
                  <p className="text-neutral-500">Warnings / errors</p>
                  <p className="font-semibold">
                    {countStatus(reviewRows, 'warning')} / {countStatus(reviewRows, 'error')}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-500">Duplicates</p>
                  <p className="font-semibold">
                    {countStatus(reviewRows, 'already imported') + countStatus(reviewRows, 'possible duplicate')}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 p-3 dark:border-neutral-800">
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter review rows">
                  {(
                    [
                      ['all', 'All'],
                      ['ready', 'Ready'],
                      ['needs-review', 'Needs review'],
                      ['duplicates', 'Duplicates'],
                      ['errors', 'Errors'],
                    ] as [ReviewFilter, string][]
                  ).map(([filter, label]) => (
                    <button
                      type="button"
                      key={filter}
                      aria-pressed={reviewFilter === filter}
                      onClick={() => setReviewFilter(filter)}
                      className={`min-h-9 rounded-md px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 ${
                        reviewFilter === filter
                          ? 'bg-pink-600 text-white'
                          : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <span>Set category on selected</span>
                  <select
                    aria-label="Bulk category"
                    className={`${inputClass()} w-40`}
                    value={bulkCategory}
                    onChange={(event) => setBulkCategory(event.target.value as (typeof EXPENSE_CATEGORIES)[number])}
                  >
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                  <Button
                    onClick={() => {
                      const ids = new Set(selectedRows.filter((row) => row.type === 'expense').map((row) => row.id));
                      pendingImportIdRef.current = null;
                      setReviewRows((rows) =>
                        rows.map((row) => (ids.has(row.id) ? setRowCategory(row, bulkCategory) : row)),
                      );
                    }}
                  >
                    Apply
                  </Button>
                </label>
              </div>
              <div
                ref={reviewScrollRef}
                className="max-h-[70vh] overflow-auto"
                role="region"
                aria-label="Transaction rows for review"
                tabIndex={0}
              >
                <div role="table" aria-label="Imported transactions" aria-rowcount={visibleRows.length + 1}>
                  <div
                    role="row"
                    className="sticky top-0 z-10 grid min-w-[1100px] grid-cols-[48px_112px_minmax(240px,2fr)_150px_92px_120px_190px] border-b border-neutral-200 bg-neutral-50 text-xs font-semibold dark:border-neutral-800 dark:bg-neutral-800"
                  >
                    <div role="columnheader" className="p-2">
                      Include
                    </div>
                    <div role="columnheader" className="sticky left-0 bg-neutral-50 p-2 dark:bg-neutral-800">
                      Date
                    </div>
                    <div role="columnheader" className="p-2">
                      Description
                    </div>
                    <div role="columnheader" className="p-2">
                      Category
                    </div>
                    <div role="columnheader" className="p-2">
                      Type
                    </div>
                    <div role="columnheader" className="p-2 text-right">
                      Amount
                    </div>
                    <div role="columnheader" className="p-2">
                      Status
                    </div>
                  </div>
                  {shouldVirtualize ? (
                    <div role="rowgroup" style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
                      {virtualItems.map((item) => {
                        const row = visibleRows[item.index];
                        return renderReviewRow(row, item.index, {
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: item.size,
                          transform: `translateY(${item.start}px)`,
                        });
                      })}
                    </div>
                  ) : (
                    <div role="rowgroup">{visibleRows.map((row, index) => renderReviewRow(row, index))}</div>
                  )}
                  {visibleRows.length === 0 && (
                    <p className="p-5 text-sm text-neutral-500">No rows match this filter.</p>
                  )}
                </div>
              </div>
            </Card>

            {!isOnline && (
              <p
                role="status"
                className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              >
                You are offline. Preview and review work here, but importing requires a connection. Rows will not be
                queued.
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-3">
              <Button icon={<ArrowLeft size={16} />} onClick={() => setStep('map')} disabled={isSubmitting}>
                Back to mapping
              </Button>
              <Button
                variant="primary"
                icon={isSubmitting ? <LoaderCircle size={16} /> : <Check size={16} />}
                disabled={!isOnline || isSubmitting || selectedRows.length === 0 || hasSelectedErrors}
                onClick={() => void importSelected()}
              >
                {isSubmitting ? 'Importing…' : `Import ${selectedRows.length} selected`}
              </Button>
            </div>
          </div>
        )}

        {step === 'success' && result && (
          <Card className="space-y-5 p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-emerald-50 p-2 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Check size={22} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">Import complete</h2>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {result.insertedCount} imported · {result.skippedCount} skipped
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-neutral-500">Income</dt>
                <dd className="font-semibold">{formatPaiseBigInt(BigInt(result.totalIncomePaise))}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Expenses</dt>
                <dd className="font-semibold">{formatPaiseBigInt(BigInt(result.totalExpensePaise))}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Rows reviewed</dt>
                <dd className="font-semibold">{result.rowCount}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Date range</dt>
                <dd className="font-semibold">
                  {result.dateFrom} – {result.dateTo}
                </dd>
              </div>
            </dl>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              The CSV file and its name were not stored. Only confirmed normalized transactions were sent.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={`/transactions?importId=${encodeURIComponent(result.importId)}`}
                className="inline-flex h-10 items-center justify-center rounded-md bg-pink-600 px-4 text-sm font-medium text-white hover:bg-pink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500"
              >
                View imported transactions
              </a>
              <Button
                icon={<RotateCcw size={15} />}
                onClick={() => void undoImport()}
                disabled={!isOnline || isUndoing || undoDone}
              >
                {isUndoing ? 'Undoing…' : undoDone ? 'Import undone' : 'Undo this import'}
              </Button>
              <Button onClick={importAnother}>Import another file</Button>
            </div>
            {!isOnline && <p className="text-sm text-amber-700 dark:text-amber-300">Reconnect to undo this import.</p>}
          </Card>
        )}
      </div>
    </div>
  );
}
