// Cursor-anchored Intelligent Autocomplete overlay: renders (1) translucent inline ghost
// suggestion text right after the terminal cursor, and (2) an adaptive floating completion
// popup with subcommands, flags, git branches, scripts, paths, and ranked history.

import { useLayoutEffect, useRef, useState } from "react";
import { app } from "../lib/app.ts";
import { useApp } from "../lib/useApp.ts";
import type { Session, CursorRect } from "../lib/session.ts";
import { fontStack } from "../lib/settings.ts";
import { t } from "../lib/i18n.ts";

export function AutocompleteOverlay({ session }: { session: Session }) {
  const s = useApp();
  const ac = s.autocomplete;
  const active = ac.paneId === session.id && s.overlay === "none" && (!!ac.ghostSuffix || (ac.popupOpen && ac.items.length > 0));
  const hint = s.fixHint && s.fixHint.paneId === session.id && s.overlay === "none" ? s.fixHint : null;
  const [rect, setRect] = useState<CursorRect | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!active && !hint) {
      setRect(null);
      return;
    }
    setRect(session.getCursorRect());
  }, [active, hint, ac.line, ac.ghostSuffix, ac.items.length, s.revision, session]);

  if ((!active && !hint) || !rect) return null;

  const font = fontStack(s.settings.fontFamily, s.platform);
  const hostEl = hostRef.current?.parentElement;
  const hostW = hostEl?.clientWidth ?? 800;
  const hostH = hostEl?.clientHeight ?? 500;
  const popupW = Math.min(380, Math.max(220, hostW - 24));
  const popupLeft = Math.max(8, Math.min(rect.left, hostW - popupW - 8));
  const spaceBelow = hostH - (rect.top + rect.cellHeight);
  const placeAbove = spaceBelow < 210 && rect.top > 210;
  const popupTop = placeAbove ? Math.max(8, rect.top - Math.min(240, ac.items.length * 30 + 28)) : rect.top + rect.cellHeight + 4;

  const formTag = (form?: string) => (form === "escaped" ? t("ac.formEscaped") : form === "quoted" ? t("ac.formQuoted") : "");

  return (
    <div ref={hostRef} className="ac-layer" aria-live="polite">
      {hint && !active && (
        <div className="ac-fix" role="status" style={{ left: `${popupLeft}px`, top: `${rect.top + rect.cellHeight + 4}px`, maxWidth: `${hostW - 16}px` }}>
          <span className="muted">{t("ac.fixHint")}</span>
          <button type="button" className="ac-fix-btn mono" onMouseDown={(e) => e.preventDefault()} onClick={() => app.acceptFixHint()}>
            {hint.fixed}
          </button>
          <span className="muted">Tab {t("ac.fixAccept")} · Esc {t("common.close")}</span>
        </div>
      )}
      {ac.ghostSuffix && (
        <span
          className="ac-ghost"
          style={{
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            fontFamily: font,
            fontSize: `${s.settings.fontSize + s.fontDelta}px`,
            lineHeight: `${rect.cellHeight}px`,
          }}
        >
          {ac.ghostSuffix}
        </span>
      )}
      {ac.popupOpen && ac.items.length > 0 && (
        <div
          className="ac-popup"
          role="listbox"
          aria-label={t("ac.title")}
          style={{ left: `${popupLeft}px`, top: `${popupTop}px`, width: `${popupW}px` }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {ac.items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={i === ac.selectedIndex}
              className={"ac-item" + (i === ac.selectedIndex ? " selected" : "")}
              onClick={() => app.acceptCompletion(i)}
            >
              <span className={`ac-kind kind-${item.kind}`}>{item.kind}</span>
              <span className="ac-label mono">{item.label}</span>
              <span className="ac-detail muted">{formTag(item.form) || item.detail}</span>
            </button>
          ))}
          <div className="ac-foot muted">
            <span>→ {t("ac.hintGhost")}</span>
            <span>Ctrl+Space {t("ac.hintAccept")}</span>
            <span>Esc {t("common.close")}</span>
          </div>
        </div>
      )}
    </div>
  );
}
