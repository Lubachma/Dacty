import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { db } from '@/db/db';
import { exportBackup, importBackup } from '@/db/backup';
import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { useT } from '@/i18n';
import { Toggle } from '@/ui/components/Toggle';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3 backdrop-blur">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}

export function SettingsPage() {
  const t = useT();
  const profile = useSettings((s) => s.profile);
  const update = useSettings((s) => s.update);
  const load = useSettings((s) => s.load);
  const push = useToasts((s) => s.push);
  const [pseudo, setPseudo] = useState(profile.pseudo);
  const [timeoutInput, setTimeoutInput] = useState(String(profile.focusTimeoutSec));
  const [confirming, setConfirming] = useState(false);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPseudo(profile.pseudo);
  }, [profile.pseudo]);

  useEffect(() => {
    setTimeoutInput(String(profile.focusTimeoutSec));
  }, [profile.focusTimeoutSec]);

  useEffect(
    () => () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    },
    [],
  );

  const savePseudo = () => {
    const clean = pseudo.trim().slice(0, 30);
    if (clean.length > 0 && clean !== profile.pseudo) void update({ pseudo: clean });
    else setPseudo(profile.pseudo);
  };

  const commitTimeout = () => {
    const parsed = Number(timeoutInput.trim());
    if (Number.isFinite(parsed) && timeoutInput.trim() !== '') {
      const clamped = Math.min(60, Math.max(1, Math.round(parsed)));
      setTimeoutInput(String(clamped));
      if (clamped !== profile.focusTimeoutSec) void update({ focusTimeoutSec: clamped });
    } else {
      setTimeoutInput(String(profile.focusTimeoutSec));
    }
  };

  const handleExport = async () => {
    const payload = await exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dacty-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    push({ title: t('settings.exportSuccess'), kind: 'info' });
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw: unknown = JSON.parse(await file.text());
      const imported = await importBackup(raw);
      await load();
      push({
        title: t('settings.importSuccess'),
        description: t('settings.importSuccessDesc', { count: imported.runs.length }),
        kind: 'info',
      });
    } catch {
      push({
        title: t('settings.importError'),
        description: t('settings.importErrorDesc'),
        kind: 'info',
      });
    }
  };

  const resetAll = async () => {
    if (!confirming) {
      setConfirming(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setConfirming(false), 3000);
      return;
    }
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    db.close();
    await db.delete();
    location.reload();
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="mb-2 text-2xl font-bold">{t('settings.title')}</h1>

      <Row label={t('settings.pseudo')}>
        <input
          aria-label={t('settings.pseudo')}
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          onBlur={savePseudo}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          maxLength={30}
          className="w-40 rounded-lg border border-line bg-bg px-3 py-1.5 text-right"
        />
      </Row>

      <Row label={t('settings.lightTheme')}>
        <Toggle
          checked={profile.theme === 'light'}
          onChange={(v) => void update({ theme: v ? 'light' : 'dark' })}
          label={t('settings.lightTheme')}
        />
      </Row>

      <Row label={t('settings.sounds')}>
        <Toggle
          checked={profile.sounds}
          onChange={(v) => void update({ sounds: v })}
          label={t('settings.sounds')}
        />
      </Row>

      <Row label={t('settings.defaultLanguage')}>
        <div className="flex gap-2">
          {(['fr', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={profile.defaultLanguage === l}
              onClick={() => void update({ defaultLanguage: l })}
              className={`rounded-lg border px-3 py-1 text-sm font-bold transition-colors ${
                profile.defaultLanguage === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {l === 'fr' ? 'Français' : 'English'}
            </button>
          ))}
        </div>
      </Row>

      <Row label={t('settings.uiLanguage')}>
        <div className="flex gap-2">
          {(['fr', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={profile.uiLanguage === l}
              onClick={() => void update({ uiLanguage: l })}
              className={`rounded-lg border px-3 py-1 text-sm font-bold transition-colors ${
                profile.uiLanguage === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {l === 'fr' ? 'Français' : 'English'}
            </button>
          ))}
        </div>
      </Row>

      <Row label={t('settings.focusTimeout')}>
        <input
          aria-label={t('settings.focusTimeoutAria')}
          type="number"
          min={1}
          max={60}
          value={timeoutInput}
          onChange={(e) => {
            setTimeoutInput(e.target.value);
            const v = Math.round(Number(e.target.value));
            if (e.target.value.trim() !== '' && v >= 1 && v <= 60) {
              void update({ focusTimeoutSec: v });
            }
          }}
          onBlur={commitTimeout}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="w-20 rounded-lg border border-line bg-bg px-3 py-1.5 text-right"
        />
      </Row>

      <Row label={t('settings.data')}>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="rounded-lg border border-line px-3 py-1 text-sm font-bold transition-colors hover:border-accent"
          >
            {t('settings.export')}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-line px-3 py-1 text-sm font-bold transition-colors hover:border-accent"
          >
            {t('settings.import')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImport(e)}
            className="hidden"
          />
        </div>
      </Row>

      <div className="mt-6 rounded-xl border border-err/40 p-4">
        <p className="mb-3 text-sm font-bold text-err">{t('settings.dangerZone')}</p>
        <button
          type="button"
          onClick={() => void resetAll()}
          className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
            confirming ? 'bg-err text-white' : 'border border-err/50 text-err'
          }`}
        >
          {confirming ? t('settings.resetConfirm') : t('settings.resetAll')}
        </button>
      </div>
    </div>
  );
}
