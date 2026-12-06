import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { addDaysISO, isValidISO, parseISO, toISO, today } from '../../lib/dates';
import { Input } from './Field';
import { useLanguage } from '../../context/LanguageContext';

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  name?: string;
  'aria-label'?: string;
}

const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const formatMonth = (date: Date, locale: string) => date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });

export function DatePicker({
  id,
  value,
  onChange,
  className,
  invalid,
  disabled,
  required,
  min,
  max,
  name,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const { language, t } = useLanguage();
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, index + 1)),
    ),
  );
  const generatedId = useId().replace(/:/g, '');
  const calendarId = `${generatedId}-calendar`;
  const titleId = `${generatedId}-calendar-title`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const focusedDayRef = useRef<HTMLButtonElement>(null);
  const closeTimeoutRef = useRef<number | undefined>(undefined);
  const todayISO = today();
  const initialDate = isValidISO(value) ? parseISO(value) : parseISO(todayISO);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => monthStart(initialDate));
  const [focusedDate, setFocusedDate] = useState(() => (isValidISO(value) ? value : todayISO));
  const [position, setPosition] = useState({ left: 8, top: 8, maxHeight: 0 });

  const selectedDate = isValidISO(value) ? value : '';
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const leadingDays = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const weeks = Array.from({ length: cellCount / 7 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => week * 7 + weekday),
  );

  function closeCalendar() {
    setOpen(false);
    window.clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = window.setTimeout(() => setMounted(false), 140);
  }

  function updatePosition() {
    const anchor = triggerRef.current?.getBoundingClientRect();
    const calendar = calendarRef.current;
    if (!anchor || !calendar) return;

    const bounds = calendar.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - bounds.width - margin));
    const availableBelow = Math.max(0, window.innerHeight - anchor.bottom - margin * 2);
    const availableAbove = Math.max(0, anchor.top - margin * 2);
    const placeBelow = availableBelow >= bounds.height || availableBelow >= availableAbove;
    const available = placeBelow ? availableBelow : availableAbove;
    const popupHeight = Math.min(bounds.height, available);
    const top = placeBelow ? anchor.bottom + margin : anchor.top - popupHeight - margin;
    setPosition({ left, top, maxHeight: available });
  }

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const reposition = () => updatePosition();
    window.addEventListener('resize', reposition);
    document.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      document.removeEventListener('scroll', reposition, true);
    };
  }, [open, viewMonth]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!rootRef.current?.contains(event.target) && !calendarRef.current?.contains(event.target)) closeCalendar();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeCalendar();
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape, true);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(closeTimeoutRef.current), []);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => focusedDayRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, viewMonth, focusedDate]);

  function showMonth(date: Date, focusDate = toISO(date)) {
    setViewMonth(monthStart(date));
    setFocusedDate(focusDate);
  }

  function chooseDate(date: string) {
    onChange(date);
    closeCalendar();
    triggerRef.current?.focus();
  }

  function moveFocusedDate(date: string, offset: number) {
    const next = addDaysISO(date, offset);
    const nextDate = parseISO(next);
    setFocusedDate(next);
    if (nextDate.getMonth() !== month || nextDate.getFullYear() !== year) showMonth(nextDate, next);
  }

  function handleDayKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, date: string) {
    const weekStartOffset = (parseISO(date).getDay() + 6) % 7;
    const movements: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekStartOffset,
      End: 6 - weekStartOffset,
    };
    const movement = movements[event.key];
    if (movement !== undefined) {
      event.preventDefault();
      moveFocusedDate(date, movement);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      const direction = event.key === 'PageUp' ? -1 : 1;
      const nextMonth = new Date(year, month + direction, 1);
      showMonth(nextMonth);
    }
  }

  function toggleCalendar() {
    if (open) {
      closeCalendar();
      return;
    }
    window.clearTimeout(closeTimeoutRef.current);
    const initial = isValidISO(value) ? parseISO(value) : parseISO(todayISO);
    showMonth(initial, isValidISO(value) ? value : todayISO);
    setMounted(true);
    setOpen(true);
  }

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className)}>
      <Input
        id={id}
        type="text"
        autoComplete="off"
        placeholder="YYYY-MM-DD"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          if (open && isValidISO(event.target.value)) showMonth(parseISO(event.target.value), event.target.value);
        }}
        disabled={disabled}
        required={required}
        name={name}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={calendarId}
        className="pr-10"
      />
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleCalendar}
        disabled={disabled}
        aria-label={t(open ? 'Close calendar' : 'Choose date')}
        aria-expanded={open}
        aria-controls={calendarId}
        title={t(open ? 'Close calendar' : 'Choose date')}
        className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      {mounted &&
        createPortal(
          <div
            ref={calendarRef}
            id={calendarId}
            role="dialog"
            aria-labelledby={titleId}
            aria-hidden={!open}
            className={cn(
              'fixed z-[60] w-[min(20rem,calc(100vw-1rem))] rounded-xl border border-neutral-200 bg-white p-3 shadow-xl shadow-neutral-900/15 dark:border-neutral-700 dark:bg-neutral-900 dark:shadow-black/40',
              open ? 'date-calendar-open' : 'date-calendar-close',
            )}
            style={{
              left: position.left,
              top: position.top,
              maxHeight: position.maxHeight || 'calc(100dvh - 1rem)',
              overflowY: 'auto',
              pointerEvents: open ? 'auto' : 'none',
            }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => showMonth(new Date(year, month - 1, 1))}
                aria-label={t('Previous month')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <ChevronLeft size={18} />
              </button>
              <h2 id={titleId} className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {formatMonth(viewMonth, locale)}
              </h2>
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => showMonth(new Date(year, month + 1, 1))}
                aria-label={t('Next month')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div role="grid" aria-label={formatMonth(viewMonth, locale)} className="space-y-1">
              <div role="row" className="grid grid-cols-7 gap-1">
                {weekdays.map((day) => (
                  <div
                    key={day}
                    role="columnheader"
                    className="py-1 text-center text-xs font-medium text-neutral-500 dark:text-neutral-400"
                  >
                    {day}
                  </div>
                ))}
              </div>
              {weeks.map((week, weekIndex) => (
                <div key={weekIndex} role="row" className="grid grid-cols-7 gap-1">
                  {week.map((index) => {
                    const day = index - leadingDays + 1;
                    if (day < 1 || day > daysInMonth) {
                      return <div key={`empty-${index}`} role="gridcell" aria-hidden="true" />;
                    }
                    const date = toISO(new Date(year, month, day));
                    const isSelected = date === selectedDate;
                    const isToday = date === todayISO;
                    const isDisabled = (!!min && date < min) || (!!max && date > max);
                    return (
                      <div key={date} role="gridcell">
                        <button
                          ref={date === focusedDate ? focusedDayRef : undefined}
                          type="button"
                          tabIndex={open ? 0 : -1}
                          disabled={isDisabled}
                          aria-label={parseISO(date).toLocaleDateString('en-IN', {
                            weekday: 'long',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })}
                          aria-current={isToday ? 'date' : undefined}
                          aria-pressed={isSelected}
                          onClick={() => chooseDate(date)}
                          onKeyDown={(event) => handleDayKeyDown(event, date)}
                          className={cn(
                            'h-9 w-full rounded-md text-sm tabular-nums transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-35',
                            isSelected
                              ? 'bg-pink-600 font-semibold text-white hover:bg-pink-700 dark:bg-pink-600 dark:hover:bg-pink-500'
                              : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800',
                            isToday &&
                              !isSelected &&
                              'ring-1 ring-inset ring-pink-500 font-semibold text-pink-700 dark:text-pink-300',
                          )}
                        >
                          {day}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-neutral-200 pt-2 dark:border-neutral-800">
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => chooseDate(todayISO)}
                className="rounded px-2 py-1.5 text-sm font-medium text-pink-700 transition-colors hover:bg-pink-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 dark:text-pink-400 dark:hover:bg-pink-500/10"
              >
                Today
              </button>
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => chooseDate('')}
                disabled={!value}
                className="rounded px-2 py-1.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-500 disabled:cursor-not-allowed disabled:opacity-40 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                Clear
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
