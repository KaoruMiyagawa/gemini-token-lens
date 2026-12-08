import { useRef, useState, type ChangeEvent } from 'react';
import { messages, type WidgetLanguage } from '../i18n';
import type { MountWidgetStore } from '../storeAdapter';

type BackupResult = Awaited<ReturnType<NonNullable<MountWidgetStore['importBackup']>>>;
type BackupState =
  | {
      phase: 'idle' | 'exportingBackup' | 'importingBackup' | 'exportedBackup'
        | 'exportFailed' | 'importFailed';
    }
  | { phase: 'imported'; result: BackupResult };

interface BackupControlsProps {
  store: MountWidgetStore;
  lang: WidgetLanguage;
}

function downloadBackup(json: string, container: HTMLElement) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `gemini-token-lens-backup-${new Date().toISOString().slice(0, 10)}.json`;
  container.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}

export function BackupControls({ store, lang }: BackupControlsProps) {
  const copy = messages[lang];
  const [state, setState] = useState<BackupState>({ phase: 'idle' });
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const backupSection = useRef<HTMLDivElement>(null);
  const pending = state.phase === 'exportingBackup' || state.phase === 'importingBackup';

  const handleExport = async () => {
    if (busy.current || !store.exportBackup || !backupSection.current) return;
    const container = backupSection.current;
    busy.current = true;
    setState({ phase: 'exportingBackup' });
    try {
      downloadBackup(await store.exportBackup(), container);
      setState({ phase: 'exportedBackup' });
    } catch {
      setState({ phase: 'exportFailed' });
    } finally {
      busy.current = false;
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy.current || !store.importBackup) return;
    busy.current = true;
    setState({ phase: 'importingBackup' });
    try {
      const result = await store.importBackup(await file.text());
      setState({ phase: 'imported', result });
    } catch {
      setState({ phase: 'importFailed' });
    } finally {
      busy.current = false;
    }
  };

  if (!store.exportBackup && !store.importBackup) return null;

  const failed = state.phase === 'exportFailed' || state.phase === 'importFailed';
  const status = state.phase === 'idle'
    ? ''
    : state.phase === 'imported'
      ? copy.importedBackup(state.result.added, state.result.upgraded, state.result.skipped)
      : copy[state.phase];

  return (
    <div ref={backupSection} className="gtl-backup-section">
      <div className="gtl-pref-row">{copy.historyBackup}</div>
      <div className="gtl-backup-actions">
        {store.exportBackup ? (
          <button
            type="button"
            className="gtl-pref-action"
            aria-disabled={pending}
            onClick={handleExport}
          >
            {copy.exportBackup}
          </button>
        ) : null}
        {store.importBackup ? (
          <>
            <button
              type="button"
              className="gtl-pref-action"
              aria-disabled={pending}
              onClick={(event) => {
                if (busy.current) return;
                event.currentTarget.focus();
                fileInput.current?.click();
              }}
            >
              {copy.importBackup}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              aria-label={copy.selectBackup}
              onChange={handleImport}
              hidden
            />
          </>
        ) : null}
      </div>
      <div className="gtl-backup-status" data-error={failed} role="status">
        {status}
      </div>
    </div>
  );
}
