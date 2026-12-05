import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type ExtendedViewMode = "edit" | "split" | "compare" | "preview";
export type MiddleSlotMode = "split" | "compare";

interface ViewModeToggleProps {
  viewMode: ExtendedViewMode;
  middleMode: MiddleSlotMode;
  onChangeViewMode: (mode: ExtendedViewMode) => void;
  onToggleMiddleMode: () => void;
  labels: {
    edit: string;
    split: string;
    compare: string;
    preview: string;
  };
}

export function ViewModeToggle({
  viewMode,
  middleMode,
  onChangeViewMode,
  onToggleMiddleMode,
  labels,
}: ViewModeToggleProps) {
  const activeSlot = viewMode === "compare" || viewMode === "split" ? "middle" : viewMode;
  const buttonsRef = useRef>(new Map());
  const [pos, setPos] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [animated, setAnimated] = useState(false);

  useLayoutEffect(() => {
    const btn = buttonsRef.current.get(activeSlot);
    if (!btn) return;
    setPos({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
    });
  }, [activeSlot, middleMode, labels.edit, labels.split, labels.compare, labels.preview]);

  useEffect(() => {
    requestAnimationFrame(() => setAnimated(true));
  }, []);

  const transition = animated
    ? "left 0.25s cubic-bezier(0.22,1,0.36,1), top 0.25s cubic-bezier(0.22,1,0.36,1), width 0.25s cubic-bezier(0.22,1,0.36,1), height 0.25s cubic-bezier(0.22,1,0.36,1)"
    : "none";

  const handleMiddleClick = () => {
    if (viewMode === "split" || viewMode === "compare") {
      onToggleMiddleMode();
    } else {
      onChangeViewMode(middleMode);
    }
  };

  return (
    <div className="relative flex items-center gap-1 bg-paper-warm/60 rounded-lg p-[2px] border border-paper-deep/30">
      <div
        className="absolute rounded-md bg-cloud shadow-[0_1px_2px_rgba(0,0,0,0.04)] pointer-events-none sliding-highlight"
        style={{ left: pos.left, top: pos.top, width: pos.width, height: pos.height, transition }}
      />
      <button
        ref={(el) => {
          if (el) buttonsRef.current.set("edit", el);
          else buttonsRef.current.delete("edit");
        }}
        type="button"
        onClick={() => onChangeViewMode("edit")}
        className={`relative z-[1] px-3 py-1 rounded-md text-[11px] transition-colors duration-200 cursor-pointer ${
          activeSlot === "edit" ? "text-bamboo font-medium" : "text-ink-ghost hover:text-ink-faint"
        }`}
      >
        {labels.edit}
      </button>

      <button
        ref={(el) => {
          if (el) buttonsRef.current.set("middle", el);
          else buttonsRef.current.delete("middle");
        }}
        type="button"
        onClick={handleMiddleClick}
        title={middleMode === "split" ? "再次点击切换为对比模式" : "再次点击切换回分栏模式"}
        className={`relative z-[1] px-3 py-1 rounded-md text-[11px] transition-colors duration-200 cursor-pointer flip-btn-perspective ${
          activeSlot === "middle"
            ? "text-bamboo font-medium"
            : "text-ink-ghost hover:text-ink-faint"
        }`}
      >
        <span className={`flip-btn-inner ${middleMode === "compare" ? "is-flipped" : ""}`}>
          <span className="flip-btn-face flip-btn-front">{labels.split}</span>
          <span className="flip-btn-face flip-btn-back">{labels.compare}</span>
        </span>
      </button>

      <button
        ref={(el) => {
          if (el) buttonsRef.current.set("preview", el);
          else buttonsRef.current.delete("preview");
        }}
        type="button"
        onClick={() => onChangeViewMode("preview")}
        className={`relative z-[1] px-3 py-1 rounded-md text-[11px] transition-colors duration-200 cursor-pointer ${
          activeSlot === "preview"
            ? "text-bamboo font-medium"
            : "text-ink-ghost hover:text-ink-faint"
        }`}
      >
        {labels.preview}
      </button>
    </div>
  );
}
