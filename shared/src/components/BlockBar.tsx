// Interactive Command Block bar: shows the latest (or navigated) completed command block's
// exit badge, execution time, and 1-click actions (Copy Command, Copy Output, Re-run,
// Save as Workflow, Jump Error).

import { useState } from "react";
import { app } from "../lib/app.ts";
import type { Session } from "../lib/session.ts";
import { api } from "../lib/tauri.ts";
import { formatDuration } from "../lib/blocks.ts";
import { t } from "../lib/i18n.ts";
import { Icon } from "./Icon.tsx";

export function BlockBar({ session }: { session: Session }) {
  const blocks = session.blocks;
  const [offsetFromEnd, setOffsetFromEnd] = useState(0);
  if (blocks.length === 0) return null;

  const idx = Math.max(0, blocks.length - 1 - Math.min(offsetFromEnd, blocks.length - 1));
  const blk = blocks[idx];
  const ok = blk.exitCode === 0;
  const dur = formatDuration(blk.finishedAt - blk.startedAt);

  return (
    <div className={"block-pill" + (ok ? " ok" : " fail")} onMouseDown={(e) => e.stopPropagation()}>
      <span className={"block-status" + (ok ? " ok" : " fail")} title={ok ? "exit 0" : `exit ${blk.exitCode}`}>
        <Icon name={ok ? "check" : "triangle-alert"} size={12} />
        {!ok && <span>{blk.exitCode}</span>}
      </span>
      {blk.command && (
        <span
          className="block-cmd mono"
          title={blk.command}
          onClick={() => session.term.scrollToLine(Math.max(0, blk.promptLine))}
        >
          {blk.command}
        </span>
      )}
      {dur && <span className="block-dur muted">{dur}</span>}
      <div className="block-actions">
        {blocks.length > 1 && (
          <>
            <button
              className="icon-button xs"
              title={t("action.prevPrompt")}
              aria-label={t("action.prevPrompt")}
              disabled={idx === 0}
              onClick={() => {
                const nextIdx = Math.max(0, idx - 1);
                setOffsetFromEnd(blocks.length - 1 - nextIdx);
                session.term.scrollToLine(Math.max(0, blocks[nextIdx].promptLine));
              }}
            >
              <Icon name="arrow-up" size={12} />
            </button>
            <button
              className="icon-button xs"
              title={t("action.nextPrompt")}
              aria-label={t("action.nextPrompt")}
              disabled={idx === blocks.length - 1}
              onClick={() => {
                const nextIdx = Math.min(blocks.length - 1, idx + 1);
                setOffsetFromEnd(blocks.length - 1 - nextIdx);
                session.term.scrollToLine(Math.max(0, blocks[nextIdx].promptLine));
              }}
            >
              <Icon name="arrow-down" size={12} />
            </button>
          </>
        )}
        <button
          className="icon-button xs"
          title={t("block.copyOutput")}
          aria-label={t("block.copyOutput")}
          onClick={() => {
            const out = session.getBlockOutput(blk.id);
            void api.clipboardWrite(out).then(() => app.showToast(t("toast.outputCopied")));
          }}
        >
          <Icon name="copy" size={12} />
        </button>
        {blk.command && (
          <>
            <button
              className="icon-button xs"
              title={t("block.rerun")}
              aria-label={t("block.rerun")}
              onClick={() => session.typeText(blk.command + "\r")}
            >
              <Icon name="play" size={12} />
            </button>
            <button
              className="icon-button xs"
              title={t("block.saveWorkflow")}
              aria-label={t("block.saveWorkflow")}
              onClick={() => app.saveCommandAsWorkflow(blk.command)}
            >
              <Icon name="sparkles" size={12} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
