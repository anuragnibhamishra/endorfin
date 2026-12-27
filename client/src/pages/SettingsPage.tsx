import { useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, LogOut, RotateCcw, Trash2, Upload } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardHeader, PageHeader } from '../components/ui/Card';
import { Field, Input, Segmented } from '../components/ui/Field';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { DATA_VERSION } from '../lib/storage';
import { parseBackup, settingsFormSchema } from '../schemas';
import type { AppData } from '../types';
import { today } from '../lib/dates';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { createReminderRepository } from '../repositories';
import type { ReminderSettings } from '../repositories';
import { transitionThemeAtPoint } from '../lib/themeTransition';

const REMINDER_SETTINGS_QUERY_KEY = ['reminder-settings'] as const;
const reminderRepository = createReminderRepository();
const reminderLeadOptions = [0, 1, 3, 7, 14, 30];

function ReminderSettingsPanel() {
  const { t } = useLanguage();
  const query = useQuery({
    queryKey: REMINDER_SETTINGS_QUERY_KEY,
    queryFn: () => reminderRepository.getSettings(),
  });

  return (
    <Card>
      <CardHeader title={t('Reminders')} />
      {query.isPending ? (
        <p role="status" className="p-5 text-sm text-neutral-500 dark:text-neutral-400">
          {t('Loading reminder settings…')}
        </p>
      ) : query.error ? (
        <p role="alert" className="p-5 text-sm text-red-600 dark:text-red-400">
          {t('Could not load reminder settings.')}
        </p>
      ) : (
        <ReminderSettingsForm key={JSON.stringify(query.data)} settings={query.data} />
      )}
    </Card>
  );
}

function ReminderSettingsForm({ settings }: { settings: ReminderSettings }) {
  const { t } = useLanguage();
  const notify = useToast();
  const queryClient = useQueryClient();
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [inAppEnabled, setInAppEnabled] = useState(settings.inAppEnabled);
  const [emailEnabled, setEmailEnabled] = useState(settings.emailEnabled);
  const [leadDays, setLeadDays] = useState(settings.leadDays);

  const update = useMutation({
    mutationFn: (nextSettings: Partial<Omit<ReminderSettings, 'emailConfigured'>>) =>
      reminderRepository.updateSettings(nextSettings),
    onSuccess: (updatedSettings) => {
      queryClient.setQueryData(REMINDER_SETTINGS_QUERY_KEY, updatedSettings);
      notify(t('Reminder settings saved'));
    },
    onError: (error: unknown) =>
      notify(t(error instanceof Error ? error.message : 'Could not save reminder settings.'), 'error'),
  });

  function saveSettings(event: FormEvent) {
    event.preventDefault();
    update.mutate({ timeZone, inAppEnabled, emailEnabled, leadDays });
  }

  function toggleLeadDay(day: number) {
    setLeadDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day].sort((a, b) => a - b),
    );
  }

  return (
    <form onSubmit={saveSettings} className="space-y-5 p-4 sm:p-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('Timezone (IANA)')} htmlFor="reminder-timezone">
          <Input
            id="reminder-timezone"
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
            placeholder="Asia/Kolkata"
            maxLength={100}
          />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t('Delivery')}</legend>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={inAppEnabled}
                onChange={(event) => setInAppEnabled(event.target.checked)}
                className="h-4 w-4 accent-pink-600"
              />
              {t('In-app notifications')}
            </label>
            <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={emailEnabled}
                disabled={!settings.emailConfigured}
                onChange={(event) => setEmailEnabled(event.target.checked)}
                className="h-4 w-4 accent-pink-600 disabled:opacity-50"
              />
              {t('Email notifications')}
            </label>
          </div>
          {!settings.emailConfigured && (
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              {t('Email reminders require configured Resend credentials.')}
            </p>
          )}
        </fieldset>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">{t('Notify me')}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {reminderLeadOptions.map((day) => (
            <label
              key={day}
              className="flex min-h-10 items-center gap-2 rounded-md border border-neutral-200 px-3 text-sm dark:border-neutral-700"
            >
              <input
                type="checkbox"
                checked={leadDays.includes(day)}
                onChange={() => toggleLeadDay(day)}
                className="h-4 w-4 accent-pink-600"
              />
              {day === 0 ? t('On the due date') : t('{days} days before').replace('{days}', String(day))}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={update.isPending}>
          {update.isPending ? t('Saving…') : t('Save reminder settings')}
        </Button>
      </div>
    </form>
  );
}

export function SettingsPage() {
  const { data, actions } = useStore();
  const [pendingTheme, setPendingTheme] = useState<'dark' | 'light' | null>(null);
  const { logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const notify = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(data.settings.name);
  const [nameError, setNameError] = useState('');

  function saveName(e: FormEvent) {
    e.preventDefault();
    const parsedName = settingsFormSchema.safeParse({ name });
    if (!parsedName.success) {
      setNameError(parsedName.error.issues[0]?.message ?? 'Enter a name.');
      return;
    }
    setNameError('');
    void actions.updateSettings({ name: parsedName.data.name }).then(
      () => notify('Profile updated'),
      (error: unknown) => notify(error instanceof Error ? error.message : 'Could not update the profile.', 'error'),
    );
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ version: DATA_VERSION, data }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `endorfin-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup downloaded');
  }

  async function importData(file: File) {
    let parsed: AppData;
    try {
      parsed = parseBackup(JSON.parse(await file.text()));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid data.';
      notify(t('That file is not a valid EndorFin backup: {message}').replace('{message}', message), 'error');
      return;
    }
    const ok = await confirm({
      title: 'Import local data?',
      message: 'A Phase 1 backup can only be imported into an empty account. The import is all-or-nothing.',
      confirmLabel: 'Import data',
    });
    if (ok) {
      try {
        await actions.importLocalData(parsed);
        setName(parsed.settings.name);
        notify('Backup imported');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not import the backup.', 'error');
      }
    }
  }

  async function loadSample() {
    const ok = await confirm({
      title: 'Load sample data?',
      message: 'This replaces your current records with fresh sample data.',
      confirmLabel: 'Load sample data',
    });
    if (ok) {
      try {
        await actions.loadSample();
        notify('Sample data loaded');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not load sample data.', 'error');
      }
    }
  }

  async function eraseAll() {
    const ok = await confirm({
      title: 'Erase all data?',
      message:
        'Every loan, payment, expense, budget and savings goal in your account will be deleted. Export a backup first if you might need it.',
      confirmLabel: 'Erase everything',
    });
    if (ok) {
      try {
        await actions.clearAll();
        notify('All data erased');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not erase the data.', 'error');
      }
    }
  }

  async function updateTheme(theme: 'dark' | 'light', event: MouseEvent<HTMLButtonElement>) {
    if (pendingTheme || theme === data.settings.theme) return;
    const previousTheme = data.settings.theme;
    const started = transitionThemeAtPoint({ x: event.clientX, y: event.clientY }, () => {
      flushSync(() => {
        setPendingTheme(theme);
        document.documentElement.classList.toggle('dark', theme === 'dark');
      });
    });
    if (!started) return;

    try {
      await actions.updateSettings({ theme });
      setPendingTheme(null);
    } catch (error) {
      flushSync(() => {
        setPendingTheme(null);
        document.documentElement.classList.toggle('dark', previousTheme === 'dark');
      });
      notify(error instanceof Error ? error.message : 'Could not update the theme.', 'error');
    }
  }

  async function signOut() {
    try {
      await logout();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not sign out.', 'error');
    }
  }

  return (
    <div className="w-full">
      <PageHeader title="Settings" description="Profile, appearance and your data." />

      <div className="space-y-6 w-full">
        <div className="flex flex-col justify-between gap-6 lg:flex-row">
          <Card className="w-full lg:w-1/2">
            <CardHeader title="Profile" />
            <form
              onSubmit={saveName}
              noValidate
              className="flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:items-end sm:p-5"
            >
              <Field label="Display name" htmlFor="set-name" error={nameError} className="min-w-0 flex-1">
                <Input
                  id="set-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  invalid={!!nameError}
                  maxLength={40}
                />
              </Field>
              <Button type="submit" variant="primary" className="w-full sm:w-auto">
                Save name
              </Button>
            </form>
          </Card>

          <Card className="w-full lg:w-1/2">
            <CardHeader title="Appearance" />
            <div className="p-5">
              <Segmented
                label="Theme"
                value={pendingTheme ?? data.settings.theme}
                onChange={(theme, event) => void updateTheme(theme, event)}
                options={[
                  { value: 'dark', label: 'Dark' },
                  { value: 'light', label: 'Light' },
                ]}
              />
              <div className="mt-5">
                <Segmented
                  label="Language"
                  value={language}
                  onChange={setLanguage}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'hi', label: 'हिन्दी' },
                  ]}
                />
              </div>
            </div>
          </Card>
        </div>
        <ReminderSettingsPanel />
        <Card>
          <CardHeader title="Data" />
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <p className="text-sm font-medium">{t('Back up your data')}</p>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {t('Download a JSON copy of your account or import a Phase 1 backup into an empty account.')}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="w-full sm:w-auto" icon={<Download size={16} />} onClick={exportData}>
                  Export
                </Button>
                <Button
                  className="w-full sm:w-auto"
                  icon={<Upload size={16} />}
                  onClick={() => fileRef.current?.click()}
                >
                  Import local data
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) importData(file);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
            <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <p className="text-sm font-medium">{t('Sample data')}</p>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {t('Replace your records with example loans, expenses, budgets and goals.')}
                </p>
              </div>
              <Button className="w-full sm:w-auto" icon={<RotateCcw size={16} />} onClick={loadSample}>
                Load sample data
              </Button>
            </div>
            <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <p className="text-sm font-medium">{t('Erase all data')}</p>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {t('Delete every record and start from a blank slate.')}
                </p>
              </div>
              <Button className="w-full sm:w-auto" variant="danger" icon={<Trash2 size={16} />} onClick={eraseAll}>
                Erase everything
              </Button>
            </div>
            <div className="flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
              <div>
                <p className="text-sm font-medium">{t('Sign out')}</p>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {t('End your current session on this device.')}
                </p>
              </div>
              <Button className="w-full sm:w-auto" icon={<LogOut size={16} />} onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Legal" />
          <div className="flex flex-wrap gap-x-6 gap-y-2 p-4 sm:p-5">
            <a
              href="/privacy-policy"
              className="min-h-10 py-2 text-sm font-medium text-pink-700 hover:underline dark:text-pink-400"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              className="min-h-10 py-2 text-sm font-medium text-pink-700 hover:underline dark:text-pink-400"
            >
              Terms of Service
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
