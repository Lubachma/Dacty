import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useT } from '@/i18n';
import type { TypingState } from '@/engine/types';
import type { CaretStyle, FontSize } from '@/db/types';
import type { Language } from '@/texts/types';
import { tokenizeCode } from '@/ui/syntax';

interface TypingAreaProps {
  state: TypingState;
  disabled?: boolean;
  runId?: number;
  source?: string;
  codeLanguage?: Language;
  fontSize?: FontSize;
  caretStyle?: CaretStyle;
  ghostCursor?: number | null;
  flashCount?: number;
  /** Returns true if typing should abort remaining buffered characters (e.g. Sudden Death reset). */
  onChar: (c: string) => boolean | void;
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

const FONT_SIZE_CLASS: Record<FontSize, string> = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-2xl',
};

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

function measureCharWidth(chars: ArrayLike<HTMLElement>, cursor: number): number {
  if (chars.length === 0 || cursor >= chars.length) return 2;
  const target = chars[cursor];
  if (!target) return 12;
  const rect = target.getClientRects()[0] ?? target.getBoundingClientRect();
  return rect.width > 2 ? rect.width : 12;
}

export function TypingArea({
  state,
  disabled = false,
  runId,
  source,
  codeLanguage,
  fontSize = 'md',
  caretStyle = 'bar',
  ghostCursor = null,
  flashCount = 0,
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
  const prevCursorRef = useRef(state.cursor);
  const ghostCursorRef = useRef(ghostCursor);
  const caretStyleRef = useRef(caretStyle);
  const composingRef = useRef(false);
  const keydownBackspaceRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onBackspaceRef = useRef(onBackspace);
  const onBackspaceWordRef = useRef(onBackspaceWord);
  const prevDisabledRef = useRef(disabled);
  const prevFlashRef = useRef(flashCount);
  const [caret, setCaret] = useState<CaretRect>({ x: 0, y: 0, h: 28 });
  const [caretWidth, setCaretWidth] = useState(12);
  const [ghostCaret, setGhostCaret] = useState<CaretRect | null>(null);
  const [focused, setFocused] = useState(true);
  const [flashing, setFlashing] = useState(false);

  const chars = useMemo(() => state.text.split(''), [state.text]);
  const syntaxTokens = useMemo(
    () => (codeLanguage ? tokenizeCode(state.text, codeLanguage) : null),
    [state.text, codeLanguage],
  );

  useLayoutEffect(() => {
    cursorRef.current = state.cursor;
    ghostCursorRef.current = ghostCursor;
    caretStyleRef.current = caretStyle;
    disabledRef.current = disabled;
    onBackspaceRef.current = onBackspace;
    onBackspaceWordRef.current = onBackspaceWord;
  });

  // Native beforeinput listener for Android soft keyboards (keyCode 229 on Backspace).
  // React's synthetic onBeforeInput does not fire for native deleteContentBackward events.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const handleBeforeInput = (e: Event) => {
      if (disabledRef.current || composingRef.current || el.value.length > 0) return;
      const inputType = (e as InputEvent).inputType;
      if (inputType === 'deleteContentBackward' || inputType === 'deleteWordBackward') {
        if (keydownBackspaceRef.current) {
          keydownBackspaceRef.current = false;
          return;
        }
        e.preventDefault();
        if (inputType === 'deleteWordBackward' && onBackspaceWordRef.current) {
          onBackspaceWordRef.current();
        } else {
          onBackspaceRef.current();
        }
      }
    };
    el.addEventListener('beforeinput', handleBeforeInput);
    return () => el.removeEventListener('beforeinput', handleBeforeInput);
  }, []);

  // Brief visual flash ONLY when Sudden Death increments flashCount (not on remount)
  useEffect(() => {
    if (flashCount === prevFlashRef.current) return;
    prevFlashRef.current = flashCount;
    setFlashing(true);
    const id = setTimeout(() => setFlashing(false), 260);
    return () => clearTimeout(id);
  }, [flashCount]);

  // Re-focus input whenever a new run starts/restarts or when resuming from pause
  useEffect(() => {
    const resumed = prevDisabledRef.current && !disabled;
    prevDisabledRef.current = disabled;
    if (!disabled && (runId !== undefined || resumed)) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [runId, disabled]);

  // Cache character span nodes + maintain a single ResizeObserver per text (never recreated on keystroke)
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    charElsRef.current = Array.from(container.querySelectorAll<HTMLElement>('[data-char]'));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const next = computeCaret(container, charElsRef.current, cursorRef.current);
      if (next) {
        setCaret((prev) =>
          prev.x === next.x && prev.y === next.y && prev.h === next.h ? prev : next,
        );
      }
      if (caretStyleRef.current !== 'bar') {
        setCaretWidth(measureCharWidth(charElsRef.current, cursorRef.current));
      }
      if (ghostCursorRef.current !== null) {
        setGhostCaret(computeCaret(container, charElsRef.current, ghostCursorRef.current));
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [state.text]);

  // Measure caret on cursor/text/font/style change + scroll active line (including reset back to 0)
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const next = computeCaret(container, charElsRef.current, state.cursor);
    if (next) {
      setCaret((prev) =>
        prev.x === next.x && prev.y === next.y && prev.h === next.h ? prev : next,
      );
    }
    if (caretStyle !== 'bar') {
      setCaretWidth(measureCharWidth(charElsRef.current, state.cursor));
    }
    const prevCursor = prevCursorRef.current;
    prevCursorRef.current = state.cursor;
    if (state.cursor > 0 || prevCursor > 0) {
      const target = charElsRef.current[Math.min(state.cursor, chars.length - 1)];
      target?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [state.cursor, state.text, chars.length, fontSize, caretStyle]);

  // Measure PB ghost cursor position when ghost advances
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || ghostCursor === null) {
      setGhostCaret(null);
      return;
    }
    const next = computeCaret(container, charElsRef.current, ghostCursor);
    setGhostCaret((prev) =>
      prev && next && prev.x === next.x && prev.y === next.y && prev.h === next.h ? prev : next,
    );
  }, [ghostCursor, state.text, fontSize]);

  const flushInput = (el: HTMLInputElement) => {
    const v = el.value;
    el.value = '';
    if (disabled || v.length === 0) return;
    for (const ch of v) {
      if (onChar(ch) === true) break;
    }
  };

  const stuckWithErrors = !disabled && state.cursor === state.text.length && state.finishedAt === null;

  const caretAnimate =
    caretStyle === 'underline'
      ? { x: caret.x, y: caret.y + Math.max(0, caret.h - 3), width: caretWidth, height: 3 }
      : caretStyle === 'block'
        ? { x: caret.x, y: caret.y, width: caretWidth, height: caret.h }
        : { x: caret.x, y: caret.y, width: 2, height: caret.h };

  const caretAppearance =
    caretStyle === 'block'
      ? 'rounded-sm bg-accent/30 border border-accent'
      : 'rounded bg-accent';

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={containerRef}
        role="presentation"
        data-testid="typing-area"
        onClick={() => {
          if (disabled && onResume) onResume();
          inputRef.current?.focus({ preventScroll: true });
        }}
        className={`relative cursor-text rounded-xl border p-6 font-type leading-relaxed break-words whitespace-pre-wrap backdrop-blur transition-colors select-none ${
          FONT_SIZE_CLASS[fontSize]
        } ${
          flashing
            ? 'border-err bg-err/10'
            : disabled
              ? 'border-line bg-surface opacity-60'
              : focused
                ? 'border-accent/60 bg-surface'
                : 'border-line bg-surface'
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
            keydownBackspaceRef.current = false;
            if (disabled) return;
            if (e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              if (onRestartShortcut) onRestartShortcut();
              else inputRef.current?.blur();
              return;
            }
            if (e.key === 'Tab' && !e.shiftKey) {
              // keep focus in the typing area on bare Tab; Shift+Tab always escapes (WCAG 2.1.2)
              e.preventDefault();
              return;
            }
            if (e.key === 'Backspace') {
              e.preventDefault();
              keydownBackspaceRef.current = true;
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

        {ghostCaret && (
          <span
            data-testid="ghost-caret"
            aria-hidden="true"
            style={{
              transform: `translate(${ghostCaret.x}px, ${ghostCaret.y}px)`,
              height: `${ghostCaret.h}px`,
            }}
            className="pointer-events-none absolute top-0 left-0 w-0.5 rounded bg-muted/70 transition-transform duration-100"
          />
        )}

        <motion.span
          data-testid="caret"
          aria-hidden="true"
          initial={false}
          className={`pointer-events-none absolute top-0 left-0 ${caretAppearance} ${
            !disabled && !focused ? 'opacity-40' : ''
          }`}
          animate={caretAnimate}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
        />

        {chars.map((ch, i) => {
          const status = state.statuses[i];
          const token = status === 'pending' && syntaxTokens ? syntaxTokens[i] : 'plain';
          const inlineStyle =
            status === 'incorrect'
              ? { backgroundColor: 'var(--heat-err-bg)', color: 'var(--heat-err-fg)' }
              : token !== 'plain'
                ? { color: `var(--syn-${token})` }
                : undefined;
          return (
            <span
              key={i}
              data-char
              style={inlineStyle}
              className={
                status === 'correct'
                  ? 'text-ok'
                  : status === 'incorrect'
                    ? 'rounded-sm text-err underline underline-offset-2'
                    : token !== 'plain'
                      ? ''
                      : 'text-muted'
              }
            >
              {ch === '\n' ? '↵\n' : ch}
            </span>
          );
        })}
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
