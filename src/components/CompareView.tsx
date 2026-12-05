import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { computeDualDiff, type DiffSegment } from "../features/compare/diffEngine";
import {
  countNoteChars,
  formatShortDate,
  formatTime,
  getDisplayTitle,
} from "../features/notes/noteUtils";
import type { NoteMetadata } from "../features/notes/types";

export interface ComparePaneData {
  sourceType: "note" | "external" | "scratch" | "empty";
  id: string | null;
  title: string;
  content: string;
  updatedAt?: string;
  filePath?: string;
  saveStateLabel?: string;
}

export interface CompareToolbarItem {
  label: string;
  title: string;
  style: string;
  action: string;
}

interface CompareViewProps {
  leftPane: ComparePaneData;
  rightPane: ComparePaneData;
  notes: NoteMetadata[];
  fontSize: number;
  splitRatio: number;
  isResizingSplit: boolean;
  onStartResizeSplit: () => void;
  splitContainerRef: RefObject<HTMLDivElement | null>;
  rightPaneDropZoneRef: RefObject<HTMLDivElement | null>;
  isDraggingNoteOverRight: boolean;
  toolbarButtons: CompareToolbarItem[];
  onApplyFormat: (textarea: HTMLTextAreaElement, action: string, side: "left" | "right") => void;
  onLeftTitleChange: (value: string) => void;
  onLeftContentChange: (value: string) => void;
  onRightTitleChange: (value: string) => void;
  onRightContentChange: (value: string) => void;
  onSelectRightNote: (noteId: string) => void;
  onOpenRightExternalFile: () => void;
  onCreateRightScratch: () => void;
  onSaveRightScratchAsNote: () => void;
  onClearRightPane: () => void;
  onSwapPanes: () => void;
  syncScroll: boolean;
  showDiff: boolean;
  allowEdit: boolean;
  onToggleSyncScroll: () => void;
  onToggleShowDiff: () => void;
  onToggleAllowEdit: () => void;
}

function DiffBackdrop({
  segments,
  fontSize,
}: {
  segments: DiffSegment[];
  fontSize: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="compare-diff-backdrop pointer-events-none select-none whitespace-pre-wrap leading-[1.9]"
      style={{ fontSize: `${fontSize}px`, tabSize: "var(--tab-indent-size, 2)" }}
    >
      {segments.map((seg, i) =>
        seg.type === "equal" ? (
          <span key={i}>{seg.text}</span>
        ) : (
          <mark
            key={i}
            className={seg.type === "add" ? "compare-diff-add" : "compare-diff-del"}
          >
            {seg.text}
          </mark>
        ),
      )}
      {"\n"}
    </div>
  );
}

export function CompareView({
  leftPane,
  rightPane,
  notes,
  fontSize,
  splitRatio,
  isResizingSplit,
  onStartResizeSplit,
  splitContainerRef,
  rightPaneDropZoneRef,
  isDraggingNoteOverRight,
  toolbarButtons,
  onApplyFormat,
  onLeftTitleChange,
  onLeftContentChange,
  onRightTitleChange,
  onRightContentChange,
  onSelectRightNote,
  onOpenRightExternalFile,
  onCreateRightScratch,
  onSaveRightScratchAsNote,
  onClearRightPane,
  onSwapPanes,
  syncScroll,
  showDiff,
  allowEdit,
  onToggleSyncScroll,
  onToggleShowDiff,
  onToggleAllowEdit,
}: CompareViewProps) {
  const leftTextareaRef = useRef<HTMLTextAreaElement>(null);
  const rightTextareaRef = useRef<HTMLTextAreaElement>(null);
  const leftBackdropRef = useRef<HTMLDivElement>(null);
  const rightBackdropRef = useRef<HTMLDivElement>(null);
  const [activeSide, setActiveSide] = useState<"left" | "right">("left");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const scrollLockRef = useRef<"left" | "right" | null>(null);
  const scrollRafRef = useRef<number>(0);
  const prevShowDiffRef = useRef(showDiff);

  const [debouncedPair, setDebouncedPair] = useState({
    left: leftPane.content,
    right: rightPane.content,
  });

  useEffect(() => {
    if (!showDiff) {
      prevShowDiffRef.current = false;
      return;
    }
    const justEnabled = !prevShowDiffRef.current;
    prevShowDiffRef.current = true;
    if (justEnabled) {
      setDebouncedPair({ left: leftPane.content, right: rightPane.content });
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedPair({ left: leftPane.content, right: rightPane.content });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [leftPane.content, rightPane.content, showDiff]);

  useEffect(() => () => cancelAnimationFrame(scrollRafRef.current), []);

  useEffect(() => {
    if (!pickerOpen) return;
    const close = () => setPickerOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  const diffResult = useMemo(() => {
    if (!showDiff || rightPane.sourceType === "empty") return null;
    return computeDualDiff(debouncedPair.left, debouncedPair.right);
  }, [debouncedPair.left, debouncedPair.right, rightPane.sourceType, showDiff]);

  const filteredNotes = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.preview.toLowerCase().includes(q) ||
        n.fileName.toLowerCase().includes(q),
    );
  }, [notes, pickerQuery]);

  const syncBackdropScroll = (side: "left" | "right") => {
    const ta = side === "left" ? leftTextareaRef.current : rightTextareaRef.current;
    const bd = side === "left" ? leftBackdropRef.current : rightBackdropRef.current;
    if (ta && bd) {
      bd.scrollTop = ta.scrollTop;
      bd.scrollLeft = ta.scrollLeft;
    }
  };

  const handleScroll = useCallback(
    (source: "left" | "right") => {
      syncBackdropScroll(source);
      if (!syncScroll) return;
      if (scrollLockRef.current && scrollLockRef.current !== source) return;

      const srcEl = source === "left" ? leftTextareaRef.current : rightTextareaRef.current;
      const dstEl = source === "left" ? rightTextareaRef.current : leftTextareaRef.current;
      if (!srcEl || !dstEl) return;

      scrollLockRef.current = source;
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = requestAnimationFrame(() => {
        const srcMax = Math.max(1, srcEl.scrollHeight - srcEl.clientHeight);
        const dstMax = Math.max(0, dstEl.scrollHeight - dstEl.clientHeight);
        const ratio = srcEl.scrollTop / srcMax;
        dstEl.scrollTop = ratio * dstMax;
        syncBackdropScroll(source === "left" ? "right" : "left");
        requestAnimationFrame(() => {
          if (scrollLockRef.current === source) scrollLockRef.current = null;
        });
      });
    },
    [syncScroll],
  );

  const leftCharCount = useMemo(() => countNoteChars(leftPane.content), [leftPane.content]);
  const rightCharCount = useMemo(() => countNoteChars(rightPane.content), [rightPane.content]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 py-1.5 border-b border-paper-deep/20 bg-paper/25 shrink-0">
        <div className="flex items-center gap-1 flex-wrap">
          {toolbarButtons.map((button) => (
            <button
              key={button.label}
              type="button"
              title={`${button.title}（作用于${activeSide === "left" ? "左栏" : "右栏"}）`}
              disabled={!allowEdit || (activeSide === "right" && rightPane.sourceType === "empty")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const ta =
                  activeSide === "left" ? leftTextareaRef.current : rightTextareaRef.current;
                if (ta) onApplyFormat(ta, button.action, activeSide);
              }}
              className={`w-8 h-8 flex items-center justify-center rounded-md text-[14px] text-ink-faint hover:text-bamboo hover:bg-paper-warm transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${button.style}`}
            >
              {button.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ToggleChip label="同步滚动" active={syncScroll} onClick={onToggleSyncScroll} />
          <ToggleChip label="差异高亮" active={showDiff} onClick={onToggleShowDiff} />
          <ToggleChip label="同步编辑" active={allowEdit} onClick={onToggleAllowEdit} />
          <button
            type="button"
            onClick={onSwapPanes}
            disabled={rightPane.sourceType === "empty"}
            title="左右互换"
            className="h-7 px-2 rounded-md text-[11px] text-ink-faint border border-paper-deep/35 hover:text-bamboo hover:bg-bamboo-mist/40 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            ⇄
          </button>
        </div>
      </div>

      <div ref={splitContainerRef} className="flex-1 flex min-h-0">
        <div className="flex flex-col min-h-0 shrink-0" style={{ width: `${splitRatio * 100}%` }}>
          <div className="px-5 pt-3 pb-2 border-b border-paper-deep/15 shrink-0">
            <input
              type="text"
              value={leftPane.title}
              readOnly={!allowEdit}
              onFocus={() => setActiveSide("left")}
              onChange={(e) => onLeftTitleChange(e.target.value)}
              placeholder="无标题笔记"
              className="w-full text-[15px] font-display font-semibold text-ink placeholder:text-ink-ghost/50 tracking-wide"
            />
            <div className="flex items-center gap-2.5 mt-1 text-[10px] text-ink-ghost font-mono tabular-nums">
              <span className="truncate max-w-[160px]">
                {leftPane.filePath
                  ? `外部 · ${leftPane.filePath}`
                  : leftPane.updatedAt
                    ? `${formatShortDate(leftPane.updatedAt)} ${formatTime(leftPane.updatedAt)}`
                    : "--"}
              </span>
              <span className="opacity-40">·</span>
              <span>{leftCharCount} 字</span>
              {leftPane.saveStateLabel && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-bamboo/70">{leftPane.saveStateLabel}</span>
                </>
              )}
              {diffResult && diffResult.deletedCount > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-red-400">-{diffResult.deletedCount}</span>
                </>
              )}
            </div>
          </div>

          <div className="relative flex-1 min-h-0 overflow-hidden px-5 py-3">
            {showDiff && diffResult && (
              <div
                ref={leftBackdropRef}
                className="absolute inset-x-5 inset-y-3 z-0 pointer-events-none compare-diff-backdrop-scroll"
              >
                <DiffBackdrop segments={diffResult.left} fontSize={fontSize} />
              </div>
            )}
            <textarea
              ref={leftTextareaRef}
              data-tab-indent="true"
              value={leftPane.content}
              readOnly={!allowEdit}
              onFocus={() => setActiveSide("left")}
              onChange={(e) => onLeftContentChange(e.target.value)}
              onScroll={() => handleScroll("left")}
              placeholder="开始写作……"
              spellCheck={false}
              className="relative z-[1] w-full h-full p-0 m-0 border-0 leading-[1.9] font-editor text-ink-soft placeholder:text-ink-ghost/40 compare-diff-textarea-layer"
              style={{
                fontSize: `${fontSize}px`,
                tabSize: "var(--tab-indent-size, 2)",
              }}
            />
          </div>
        </div>

        <div
          className={`w-1.5 shrink-0 cursor-col-resize group relative flex items-center justify-center transition-colors ${
            isResizingSplit ? "bg-bamboo/20" : "hover:bg-bamboo/10"
          }`}
          onMouseDown={(e) => {
            e.preventDefault();
            onStartResizeSplit();
          }}
        >
          <div
            className="w-px h-full bg-paper-deep/60 group-hover:bg-bamboo/45 transition-colors"
            style={{ opacity: "var(--app-split-divider-opacity, 1)" }}
          />
        </div>

        <div
          ref={rightPaneDropZoneRef}
          className={`flex-1 flex flex-col min-h-0 min-w-0 relative transition-colors ${
            isDraggingNoteOverRight ? "bg-bamboo-mist/35 ring-2 ring-inset ring-bamboo/40" : ""
          }`}
        >
          <div className="px-5 pt-3 pb-2 border-b border-paper-deep/15 shrink-0">
            <div className="flex items-center gap-2">
              {rightPane.sourceType === "empty" ? (
                <span className="flex-1 text-[15px] font-display font-medium text-ink-ghost">
                  待载入对比文稿
                </span>
              ) : (
                <input
                  type="text"
                  value={rightPane.title}
                  readOnly={!allowEdit || rightPane.sourceType === "external"}
                  onFocus={() => setActiveSide("right")}
                  onChange={(e) => onRightTitleChange(e.target.value)}
                  placeholder="对比文稿标题"
                  className="flex-1 min-w-0 text-[15px] font-display font-semibold text-ink placeholder:text-ink-ghost/50 tracking-wide"
                />
              )}

              <div
                className="relative flex items-center gap-1 shrink-0"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  className="h-6 px-2 rounded-md text-[11px] text-ink-faint border border-paper-deep/35 hover:text-bamboo hover:bg-bamboo-mist/40 transition-colors cursor-pointer"
                >
                  选笔记
                </button>
                <button
                  type="button"
                  onClick={onOpenRightExternalFile}
                  className="h-6 px-2 rounded-md text-[11px] text-ink-faint border border-paper-deep/35 hover:text-bamboo hover:bg-bamboo-mist/40 transition-colors cursor-pointer"
                >
                  打开文件
                </button>
                {rightPane.sourceType === "scratch" && (
                  <button
                    type="button"
                    onClick={onSaveRightScratchAsNote}
                    className="h-6 px-2 rounded-md text-[11px] text-bamboo border border-bamboo/35 hover:bg-bamboo-mist/50 transition-colors cursor-pointer"
                  >
                    存为笔记
                  </button>
                )}
                {rightPane.sourceType !== "empty" && (
                  <button
                    type="button"
                    onClick={onClearRightPane}
                    title="清空右栏"
                    className="w-6 h-6 flex items-center justify-center rounded-md text-ink-ghost hover:text-red-400 hover:bg-danger-bg transition-colors cursor-pointer"
                  >
                    ×
                  </button>
                )}

                {pickerOpen && (
                  <div className="absolute right-0 top-8 z-40 w-[260px] max-h-[300px] flex flex-col rounded-lg bg-cloud/98 border border-paper-deep/50 shadow-lg overflow-hidden">
                    <div className="p-2 border-b border-paper-deep/25">
                      <input
                        type="text"
                        autoFocus
                        value={pickerQuery}
                        onChange={(e) => setPickerQuery(e.target.value)}
                        placeholder="搜索花笺笔记…"
                        className="w-full h-7 px-2 rounded-md bg-paper-warm/80 text-[12px] text-ink"
                      />
                    </div>
                    <div className="flex-1 overflow-y-auto py-1">
                      {filteredNotes.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            onSelectRightNote(n.id);
                            setPickerOpen(false);
                            setPickerQuery("");
                          }}
                          className="w-full text-left px-3 py-1.5 text-[12px] text-ink-soft hover:bg-bamboo-mist/60 hover:text-bamboo truncate cursor-pointer"
                        >
                          {getDisplayTitle(n)}
                        </button>
                      ))}
                      {filteredNotes.length === 0 && (
                        <div className="px-3 py-4 text-center text-[11px] text-ink-ghost">
                          无匹配笔记
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 mt-1 text-[10px] text-ink-ghost font-mono tabular-nums">
              <span className="truncate max-w-[160px]">
                {rightPane.sourceType === "empty"
                  ? "支持从左侧拖入笔记或拖入外部文本"
                  : rightPane.sourceType === "scratch"
                    ? "临时草稿"
                    : rightPane.filePath
                      ? `外部 · ${rightPane.filePath}`
                      : rightPane.updatedAt
                        ? `${formatShortDate(rightPane.updatedAt)} ${formatTime(rightPane.updatedAt)}`
                        : "--"}
              </span>
              {rightPane.sourceType !== "empty" && (
                <>
                  <span className="opacity-40">·</span>
                  <span>{rightCharCount} 字</span>
                </>
              )}
              {rightPane.saveStateLabel && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-bamboo/70">{rightPane.saveStateLabel}</span>
                </>
              )}
              {diffResult && diffResult.addedCount > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span className="text-emerald-500">+{diffResult.addedCount}</span>
                </>
              )}
            </div>
          </div>

          {rightPane.sourceType === "empty" ? (
            <div className="flex-1 p-5 flex flex-col">
              <button
                type="button"
                onClick={onCreateRightScratch}
                className="w-11 h-11 rounded-xl border border-dashed border-bamboo/45 text-bamboo/80 hover:text-bamboo hover:bg-bamboo-mist/40 flex items-center justify-center text-[22px] leading-none transition-colors cursor-pointer"
                title="新建临时草稿或直接拖入文稿"
              >
                +
              </button>
              <div className="mt-4 space-y-1.5 text-[12px] text-ink-ghost leading-relaxed">
                <p>将左侧目录栏中的笔记拖入此处，或直接从桌面拖入任意文本 / 代码文件进行对比。</p>
                <p>也可以点击上方「+」进入临时粘贴草稿，或点右上角「选笔记 / 打开文件」。</p>
              </div>
            </div>
          ) : (
            <div className="relative flex-1 min-h-0 overflow-hidden px-5 py-3">
              {showDiff && diffResult && (
                <div
                  ref={rightBackdropRef}
                  className="absolute inset-x-5 inset-y-3 z-0 pointer-events-none compare-diff-backdrop-scroll"
                >
                  <DiffBackdrop segments={diffResult.right} fontSize={fontSize} />
                </div>
              )}
              <textarea
                ref={rightTextareaRef}
                data-tab-indent="true"
                value={rightPane.content}
                readOnly={!allowEdit}
                onFocus={() => setActiveSide("right")}
                onChange={(e) => onRightContentChange(e.target.value)}
                onScroll={() => handleScroll("right")}
                placeholder="粘贴或输入对比文本……"
                spellCheck={false}
                className="relative z-[1] w-full h-full p-0 m-0 border-0 leading-[1.9] font-editor text-ink-soft placeholder:text-ink-ghost/40 compare-diff-textarea-layer"
                style={{
                  fontSize: `${fontSize}px`,
                  tabSize: "var(--tab-indent-size, 2)",
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-7 px-2.5 rounded-md text-[11px] border transition-colors cursor-pointer ${
        active
          ? "bg-bamboo-mist/70 border-bamboo/40 text-bamboo font-medium"
          : "bg-transparent border-paper-deep/35 text-ink-ghost hover:text-ink-faint"
      }`}
    >
      {label}
    </button>
  );
}
