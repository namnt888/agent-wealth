import { Check, ChevronDown, Search, X } from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
  imageUrl?: string | null;
}

export interface SelectDropdownProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  placeholder?: string;
  testId?: string;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  align?: "left" | "right";
}

export function SelectDropdown({
  value,
  options,
  onChange,
  icon,
  placeholder = "Chọn...",
  testId,
  className = "",
  searchable,
  searchPlaceholder = "Tìm nhanh...",
  align = "right",
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);
  const showSearch = searchable ?? options.length > 6;

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.badge ? opt.badge.toLowerCase().includes(q) : false),
    );
  }, [options, searchQuery]);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      return;
    }

    if (showSearch) {
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, showSearch]);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex w-full items-center justify-between gap-2 h-9 px-3 rounded-md border border-light-outline-variant bg-light-surface text-label-md text-light-on-surface hover:bg-light-surface-container-low focus:outline-none focus:ring-2 focus:ring-light-tertiary/30 transition-colors"
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          {selectedOption?.imageUrl ? (
            <img
              src={selectedOption.imageUrl}
              alt=""
              className="w-4 h-4 object-contain shrink-0"
              loading="lazy"
            />
          ) : icon ? (
            <span className="shrink-0 text-light-on-surface-variant inline-flex items-center">
              {icon}
            </span>
          ) : null}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge ? (
            <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[11px] font-medium bg-light-surface-container text-light-on-surface-variant">
              {selectedOption.badge}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-light-on-surface-variant transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          data-testid={testId ? `${testId}-menu` : undefined}
          className={`absolute ${align === "left" ? "left-0" : "right-0"} z-[70] mt-1.5 min-w-[220px] w-max max-w-[300px] max-h-72 overflow-y-auto rounded-md border border-light-outline-variant bg-light-surface p-1 shadow-lg`}
        >
          {showSearch ? (
            <div className="sticky top-0 z-10 bg-light-surface pb-1 mb-1 border-b border-light-outline-variant">
              <div className="relative flex items-center">
                <Search
                  className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid={testId ? `${testId}-search` : undefined}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full h-8 pl-7 pr-7 rounded-sm bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    data-testid={testId ? `${testId}-search-clear` : undefined}
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-1.5 w-5 h-5 rounded-sm flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {filteredOptions.length === 0 ? (
            <div className="px-2.5 py-2 text-body-sm text-light-on-surface-variant">
              {searchQuery.trim()
                ? "Không tìm thấy kết quả"
                : "Không có lựa chọn"}
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setSearchQuery("");
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-body-sm transition-colors ${
                    isSelected
                      ? "bg-light-surface-container font-medium text-light-on-surface"
                      : "text-light-on-surface hover:bg-light-surface-container-low"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected
                          ? "text-light-tertiary opacity-100"
                          : "opacity-0"
                      }`}
                      aria-hidden="true"
                    />
                    {opt.imageUrl ? (
                      <img
                        src={opt.imageUrl}
                        alt=""
                        className="w-4 h-4 object-contain shrink-0"
                        loading="lazy"
                      />
                    ) : null}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.badge ? (
                    <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[11px] font-medium bg-light-surface-container-high text-light-on-surface-variant">
                      {opt.badge}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
