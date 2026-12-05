import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useT } from '@/i18n';
import type { TypingState } from '@/engine/types';

interface TypingAreaProps {
  state: TypingState;
  disabled?: boolean;
  runId?: number;
  source?: string;
  onChar: (c: string) => void;
  onBackspace: () => void;
  onBackspaceWord?: () => void;
  onResume?: () => void;
  onRestartShortcut?: () => void;
}

export interface CaretRect {
  x: number;
  y: number;
  h: number;
}

// Cursor position measured from the container's padding box: that's the
// origin for a child positioned with left-0/top-0 (the border is excluded).
// We use the first fragment of the target character: "↵\n" spans produce a
// second, empty one on the next line — the bounding rect would otherwise be
// two lines tall.
export function computeCaret(
  container: HTMLElement,
  chars: ArrayLike<HTMLElement>,
  cursor: number,
): CaretRect | null {
  if (chars.length === 0) return null;
  const idx = Math.min(cursor, chars.length - 1);
  const target = chars[idx];
  if (!target) return null;
  const rect = target.getClientRects()[0] ?? target.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  const originX = cRect.left + container.clientLeft;
  const originY = cRect.top + container.clientTop;
  return {
    x: (cursor >= chars.length ? rect.right : rect.left) - originX,
    y: rect.top - originY,
    h: rect.height,
  };
}

export function TypingArea({
  state,
  disabled = false,
  runId,
  source,
  onChar,
  onBackspace,
  onBackspaceWord,
  onResume,
  onRestartShortcut,
}: TypingAreaProps) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const charElsRef = useRef<HTMLElement[]>([]);
  const cursorRef = useRef(state.cursor);
  const composingRef = useRef(false);
  const prevDisabledRef = useRef(disabled);
  const [caret, setCaret] = useState<CaretRect>({ x: 0, y: 0, h: 28 });
  const [focused, setFocused] = useState(true);

  const chars = useMemo(() => state.text.split(''), [state.text]);
  charElsRef.current.length = chars.length;
  cursorRef.current = state.cursor;

  // Re-focus input whenever a new run starts/restarts or when resuming from pause
  useEffect(() => {
    const resumed = prevDisabledRef.current && !disabled;
    prevDisabledRef.current = disabled;
    if (!disabled && (runId !== undefined || resumed)) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [runId, disabled]);

  // Measure caret on cursor or text change + keep active line visible for long texts
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const next = computeCaret(container, charElsRef.current, state.cursor);
    if (next) setCaret(next);
    if (state.cursor > 0) {
      const target = charElsRef.current[Math.min(state.cursor, chars.length - 1)];
      target?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [state.cursor, state.text, chars.length]);

  // Keep a single ResizeObserver per text (not recreated on every keystroke)
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const next = computeCaret(container, charElsRef.current, cursorRef.current);
      if (next) setCaret(next);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [state.text]);

  const flushInput = (el: HTMLInputElement) => {
    const v = el.value;
    el.value = '';
    if (disabled || v.length === 0) return;
    for (const ch of v) onChar(ch);
  };

  const stuckWithErrors = !disabled && state.cursor === state.text.length && state.finishedAt === null;

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={containerRef}
        data-testid="typing-area"
        onClick={() => {
          if (disabled && onResume) onResume();
          inputRef.current?.focus({ preventScroll: true });
        }}
        className={`relative cursor-text rounded-xl border bg-surface p-6 font-type text-xl leading-relaxed break-words whitespace-pre-wrap backdrop-blur transition-colors select-none ${
          disabled
            ? 'border-line opacity-60'
            : focused
              ? 'border-accent/60'
              : 'border-line'
        }`}
      >
        <input
          ref={inputRef}
          aria-label={t('run.typingAria')}
          className="pointer-events-none fixed top-0 left-0 h-1 w-1 opacity-0"
          autoFocus
          defaultValue=""
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            composingRef.current = false;
            flushInput(e.currentTarget);
          }}
          onChange={(e) => {
            // composed characters (dead keys, IME): wait for compositionEnd
            if (composingRef.current) return;
            flushInput(e.target);
          }}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return;
            if (e.key === 'Escape' && onRestartShortcut) {
              e.preventDefault();
              onRestartShortcut();
              return;
            }
            if (e.key === 'Tab') {
              // keep focus in the typing area during the run
              e.preventDefault();
              return;
            }
            if (e.key === 'Backspace') {
              e.preventDefault();
              if ((e.ctrlKey || e.altKey) && onBackspaceWord) onBackspaceWord();
              else onBackspace();
              return;
            }
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              onChar('\n');
              return;
            }
            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              onChar(e.key);
            }
          }}
          onPaste={(e) => e.preventDefault()}
        />
        <motion.span
          data-testid="caret"
          className={`pointer-events-none absolute top-0 left-0 w-0.5 rounded bg-accent ${
            !disabled && !focused ? 'opacity-40' : ''
          }`}
          animate={{ x: caret.x, y: caret.y, height: caret.h }}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
        />
        {chars.map((ch, i) => (
          <span
            key={i}
            ref={(el) => {
              if (el) charElsRef.current[i] = el;
            }}
            data-char
            className={
              state.statuses[i] === 'correct'
                ? 'text-ok'
                : state.statuses[i] === 'incorrect'
                  ? 'rounded-sm bg-err/25 text-err underline underline-offset-2'
                  : 'text-muted'
            }
          >
            {ch === '\n' ? '↵\n' : ch}
          </span>
        ))}
      </div>

      {source && (
        <p className="text-right text-sm italic text-muted">— {source}</p>
      )}

      {!disabled && !focused && (
        <p className="text-center text-xs text-muted">{t('run.focusPrompt')}</p>
      )}

      {stuckWithErrors && (
        <p role="status" className="text-center text-sm font-medium text-err">
          {t('run.fixErrorsHint')}
        </p>
      )}
    </div>
  );
}
