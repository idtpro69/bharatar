import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import {
  getLanguageInfo,
  GLOBAL_LANGUAGES,
  INDIAN_LANGUAGES,
  type LanguageMetadata,
} from '../data/languages';

interface LanguageSwitcherProps {
  value: string;
  onChange: (code: string) => void;
  variant?: 'header' | 'hud' | 'modal';
  ariaLabel?: string;
}

export function LanguageSwitcher({
  value,
  onChange,
  variant = 'header',
  ariaLabel = 'Choose language',
}: LanguageSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const active = getLanguageInfo(value);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const { indianFiltered, globalFiltered } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (l: LanguageMetadata) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q) ||
      l.bcp47.toLowerCase().includes(q);
    return {
      indianFiltered: INDIAN_LANGUAGES.filter(match),
      globalFiltered: GLOBAL_LANGUAGES.filter(match),
    };
  }, [query]);

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  const buttonClasses =
    variant === 'hud'
      ? 'hud-panel flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#F5EFE6] hover:border-[#D4A373]/60'
      : variant === 'modal'
      ? 'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0F172A] px-3.5 py-2.5 text-sm text-[#F5EFE6] hover:border-[#D4A373]'
      : 'flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D4A373]/35 bg-[#D4A373]/10 px-2.5 text-xs font-semibold text-[#F5EFE6] hover:border-[#D4A373]';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={buttonClasses}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#E6BE94]" />
          <span className="max-w-[130px] truncate">{active.nativeName}</span>
          {active.dir === 'rtl' && (
            <span className="font-mono text-[9px] text-[#D4A373]">RTL</span>
          )}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[#E6BE94]/80 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className={`hud-panel-solid absolute z-50 mt-2 w-[300px] sm:w-[340px] overflow-hidden rounded-2xl border border-[#D4A373]/35 shadow-2xl ${
            variant === 'modal' ? 'inset-x-0 w-full' : 'end-0'
          }`}
          role="dialog"
          aria-label="Global Language Selector"
        >
          <div className="border-b border-white/10 p-2.5">
            <label className="relative block">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#F5EFE6]/45" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 125+ languages..."
                className="w-full rounded-lg border border-white/15 bg-white/5 py-2 ps-8 pe-3 text-xs text-[#F5EFE6] placeholder:text-[#F5EFE6]/45 focus:border-[#D4A373] focus:outline-none"
                aria-label="Search languages"
              />
            </label>
          </div>

          <div className="max-h-[340px] overflow-y-auto p-1.5 thin-scroll" role="listbox">
            {indianFiltered.length > 0 && (
              <div className="mb-2">
                <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#D4A373]">
                  22 Scheduled Indian Languages + English
                </p>
                {indianFiltered.map((lang) => {
                  const selected = lang.code === active.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleSelect(lang.code)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors ${
                        selected
                          ? 'bg-[#D4A373]/20 text-[#E6BE94]'
                          : 'text-[#F5EFE6]/88 hover:bg-white/10'
                      }`}
                      role="option"
                      aria-selected={selected}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{lang.nativeName}</span>{' '}
                        <span className="text-[11px] text-[#F5EFE6]/55">({lang.name})</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {lang.dir === 'rtl' && (
                          <span className="font-mono text-[9px] text-[#D4A373]">RTL</span>
                        )}
                        {selected && <Check className="h-3.5 w-3.5 text-[#D4A373]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {globalFiltered.length > 0 && (
              <div>
                <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#D4A373]">
                  Global Visitor Languages ({globalFiltered.length})
                </p>
                {globalFiltered.map((lang) => {
                  const selected = lang.code === active.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleSelect(lang.code)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors ${
                        selected
                          ? 'bg-[#D4A373]/20 text-[#E6BE94]'
                          : 'text-[#F5EFE6]/88 hover:bg-white/10'
                      }`}
                      role="option"
                      aria-selected={selected}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{lang.nativeName}</span>{' '}
                        <span className="text-[11px] text-[#F5EFE6]/55">({lang.name})</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {lang.dir === 'rtl' && (
                          <span className="font-mono text-[9px] text-[#D4A373]">RTL</span>
                        )}
                        {selected && <Check className="h-3.5 w-3.5 text-[#D4A373]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {indianFiltered.length === 0 && globalFiltered.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-[#F5EFE6]/55">
                No matching language found.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
