import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { db } from '@/db/db';
import { exportBackup, importBackup } from '@/db/backup';
import type { CaretStyle, FontSize, KeyboardLayout, SoundProfile } from '@/db/types';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { Toggle } from '@/ui/components/Toggle';
import { playKey } from '@/ui/sounds';

const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB safety limit

const FONT_SIZES: { id: FontSize; key: TranslationKey }[] = [
  { id: 'sm', key: 'settings.fontSize.sm' },
  { id: 'md', key: 'settings.fontSize.md' },
  { id: 'lg', key: 'settings.fontSize.lg' },
];

const CARET_STYLES: { id: CaretStyle; key: TranslationKey }[] = [
  { id: 'bar', key: 'settings.caretStyle.bar' },
  { id: 'block', key: 'settings.caretStyle.block' },
  { id: 'underline', key: 'settings.caretStyle.underline' },
];

const SOUND_PROFILES: { id: SoundProfile; key: TranslationKey }[] = [
  { id: 'soft', key: 'settings.soundProfile.soft' },
  { id: 'thock', key: 'settings.soundProfile.thock' },
  { id: 'clicky', key: 'settings.soundProfile.clicky' },
];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3 backdrop-blur">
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
    try {
      const payload = await exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dacty-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      push({ title: t('settings.exportSuccess'), kind: 'info' });
    } catch {
      push({ title: t('settings.exportError'), kind: 'info' });
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('File too large');
      const raw: unknown = JSON.parse(await file.text());
      const imported = await importBackup(raw);
      useRunStore.getState().reset();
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
    try {
      localStorage.removeItem('dacty:theme');
      localStorage.removeItem('dacty:lang');
    } catch {
      // storage unavailable
    }
    db.close();
    await db.delete();
    location.reload();
  };

  const pillClass = (active: boolean) =>
    `rounded-lg border px-3 py-1 text-sm font-bold transition-colors ${
      active ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
    }`;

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

      <Row label={t('settings.zenMode')}>
        <Toggle
          checked={profile.zenMode}
          onChange={(v) => void update({ zenMode: v })}
          label={t('settings.zenMode')}
        />
      </Row>

      <Row label={t('settings.showGhost')}>
        <Toggle
          checked={profile.showGhost}
          onChange={(v) => void update({ showGhost: v })}
          label={t('settings.showGhost')}
        />
      </Row>

      <Row label={t('settings.fontSize')}>
        <div className="flex gap-2">
          {FONT_SIZES.map(({ id, key }) => (
            <button
              key={id}
              type="button"
              aria-pressed={profile.fontSize === id}
              onClick={() => void update({ fontSize: id })}
              className={pillClass(profile.fontSize === id)}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </Row>

      <Row label={t('settings.caretStyle')}>
        <div className="flex gap-2">
          {CARET_STYLES.map(({ id, key }) => (
            <button
              key={id}
              type="button"
              aria-pressed={profile.caretStyle === id}
              onClick={() => void update({ caretStyle: id })}
              className={pillClass(profile.caretStyle === id)}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </Row>

      <Row label={t('settings.sounds')}>
        <Toggle
          checked={profile.sounds}
          onChange={(v) => void update({ sounds: v })}
          label={t('settings.sounds')}
        />
      </Row>

      {profile.sounds && (
        <Row label={t('settings.soundProfile')}>
          <div className="flex gap-2">
            {SOUND_PROFILES.map(({ id, key }) => (
              <button
                key={id}
                type="button"
                aria-pressed={profile.soundProfile === id}
                onClick={() => {
                  void update({ soundProfile: id });
                  playKey();
                }}
                className={pillClass(profile.soundProfile === id)}
              >
                {t(key)}
              </button>
            ))}
          </div>
        </Row>
      )}

      <Row label={t('settings.keyboardLayout')}>
        <div className="flex gap-2">
          {(['azerty', 'qwerty'] as const satisfies readonly KeyboardLayout[]).map((layout) => (
            <button
              key={layout}
              type="button"
              aria-pressed={profile.keyboardLayout === layout}
              onClick={() => void update({ keyboardLayout: layout })}
              className={`${pillClass(profile.keyboardLayout === layout)} uppercase`}
            >
              {layout}
            </button>
          ))}
        </div>
      </Row>

      <Row label={t('settings.defaultLanguage')}>
        <div className="flex gap-2">
          {(['fr', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={profile.defaultLanguage === l}
              onClick={() => void update({ defaultLanguage: l })}
              className={pillClass(profile.defaultLanguage === l)}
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
              className={pillClass(profile.uiLanguage === l)}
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
          onChange={(e) => setTimeoutInput(e.target.value)}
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
            confirming ? 'bg-err-strong text-white' : 'border border-err/50 text-err'
          }`}
        >
          {confirming ? t('settings.resetConfirm') : t('settings.resetAll')}
        </button>
      </div>
    </div>
  );
}
