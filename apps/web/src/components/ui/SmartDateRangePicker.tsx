import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface SmartDateRangePickerProps {
  startDate: string; // YYYY-MM-DD or ''
  endDate: string; // YYYY-MM-DD or ''
  onChange: (start: string, end: string) => void;
  testId?: string;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, month0: number, day: number): string {
  return `${year}-${pad2(month0 + 1)}-${pad2(day)}`;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function parseInitialMonth(iso: string): { year: number; month0: number } {
  const match = iso.match(/^(\d{4})-(\d{2})/);
  if (match) {
    return {
      year: Number(match[1]),
      month0: Math.max(0, Math.min(11, Number(match[2]) - 1)),
    };
  }
  const now = new Date();
  return { year: now.getFullYear(), month0: now.getMonth() };
}

export function SmartDateRangePicker({
  startDate,
  endDate,
  onChange,
  testId = "smart-date-range-picker",
}: SmartDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [hoverDate, setHoverDate] = useState<string>("");
  const [pickingSecond, setPickingSecond] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const initial = parseInitialMonth(startDate || endDate);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth0, setViewMonth0] = useState(initial.month0);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setPickingSecond(false);
        setHoverDate("");
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPickingSecond(false);
        setHoverDate("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  // Normalized range for display & highlighting (handles reverse selection seamlessly)
  const [normStart, normEnd] = useMemo(() => {
    if (pickingSecond && startDate && hoverDate) {
      return startDate <= hoverDate
        ? [startDate, hoverDate]
        : [hoverDate, startDate];
    }
    if (startDate && endDate) {
      return startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
    }
    return [startDate || endDate || "", ""];
  }, [startDate, endDate, pickingSecond, hoverDate]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth0, 1);
    const daysInMonth = new Date(viewYear, viewMonth0 + 1, 0).getDate();
    // Monday-first offset (0 = Mon ... 6 = Sun)
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(viewYear, viewMonth0, d), day: d });
    }
    return cells;
  }, [viewYear, viewMonth0]);

  const handleDayClick = (iso: string) => {
    if (!pickingSecond || !startDate) {
      // First click: set single day & enter range-picking mode
      onChange(iso, "");
      setPickingSecond(true);
      return;
    }
    // Second click: normalize order even if user picked backwards (e.g. Dec -> Nov)
    if (iso === startDate) {
      onChange(iso, "");
    } else if (iso < startDate) {
      onChange(iso, startDate);
    } else {
      onChange(startDate, iso);
    }
    setPickingSecond(false);
    setHoverDate("");
    setOpen(false);
  };

  const shiftMonth = (delta: number) => {
    let nextM = viewMonth0 + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewMonth0(nextM);
    setViewYear(nextY);
  };

  const applyPreset = (daysBack: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - daysBack);
    const endIso = toIsoDate(end.getFullYear(), end.getMonth(), end.getDate());
    const startIso = toIsoDate(
      start.getFullYear(),
      start.getMonth(),
      start.getDate(),
    );
    onChange(startIso, daysBack === 0 ? "" : endIso);
    setPickingSecond(false);
    setOpen(false);
  };

  const labelText = useMemo(() => {
    if (startDate && endDate) {
      const [a, b] =
        startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
      return `${formatDisplayDate(a)} → ${formatDisplayDate(b)}`;
    }
    if (startDate) return formatDisplayDate(startDate);
    return "Chọn ngày / khoảng ngày";
  }, [startDate, endDate]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          data-testid={testId}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={`inline-flex items-center gap-2 h-9 px-3 rounded-md border text-label-md font-label transition-colors ${
            startDate || endDate || open
              ? "border-light-primary bg-light-surface-container-low text-light-on-surface"
              : "border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container-low"
          }`}
        >
          <Calendar
            className="w-3.5 h-3.5 text-light-primary shrink-0"
            aria-hidden="true"
          />
          <span className="tabular-nums whitespace-nowrap">{labelText}</span>
        </button>

        {(startDate || endDate) && (
          <button
            type="button"
            aria-label="Xóa ngày đã chọn"
            onClick={() => {
              onChange("", "");
              setPickingSecond(false);
              setHoverDate("");
            }}
            className="h-9 px-2 rounded-md border border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low text-light-on-surface-variant"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div
          data-testid={`${testId}-popover`}
          className="absolute left-0 mt-1.5 z-50 w-72 rounded-md border border-light-outline-variant bg-light-surface shadow-lg p-3"
        >
          {/* Header: Month / Year nav */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Tháng trước"
              className="w-7 h-7 rounded hover:bg-light-surface-container flex items-center justify-center text-light-on-surface-variant"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-title text-title-sm text-light-on-surface tabular-nums">
              Tháng {pad2(viewMonth0 + 1)} / {viewYear}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Tháng sau"
              className="w-7 h-7 rounded hover:bg-light-surface-container flex items-center justify-center text-light-on-surface-variant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Helper hint */}
          <p className="text-[11px] font-body text-light-on-surface-variant mb-2">
            {pickingSecond
              ? "Chọn ngày kết thúc (hỗ trợ chọn ngược ngày)"
              : "Click 1 ngày hoặc chọn 2 ngày bất kỳ để lọc khoảng"}
          </p>

          {/* Weekday header */}
          <div className="grid grid-cols-7 gap-0.5 mb-1 text-center">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="text-[11px] font-label text-light-on-surface-variant py-0.5"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || !cell.day) {
                return (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: static empty calendar pad cells
                    key={`empty-${idx}`}
                    className="h-8"
                  />
                );
              }
              const isStart = normStart === cell.iso;
              const isEnd = normEnd === cell.iso;
              const isInRange =
                Boolean(normStart && normEnd) &&
                cell.iso > normStart &&
                cell.iso < normEnd;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleDayClick(cell.iso!)}
                  onMouseEnter={() => {
                    if (pickingSecond) setHoverDate(cell.iso!);
                  }}
                  className={`h-8 w-full rounded text-label-sm font-label tabular-nums transition-colors ${
                    isStart || isEnd
                      ? "bg-light-primary text-light-on-primary font-semibold"
                      : isInRange
                        ? "bg-light-primary/15 text-light-primary"
                        : "text-light-on-surface hover:bg-light-surface-container"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Quick presets */}
          <div className="mt-2.5 pt-2 border-t border-light-outline-variant/60 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyPreset(0)}
                className="px-2 py-1 rounded text-[11px] font-label bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => applyPreset(6)}
                className="px-2 py-1 rounded text-[11px] font-label bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface"
              >
                7 ngày
              </button>
              <button
                type="button"
                onClick={() => applyPreset(29)}
                className="px-2 py-1 rounded text-[11px] font-label bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface"
              >
                30 ngày
              </button>
            </div>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  onChange("", "");
                  setPickingSecond(false);
                }}
                className="px-2 py-1 rounded text-[11px] font-label text-light-error hover:bg-light-error-container/50"
              >
                Xóa
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
