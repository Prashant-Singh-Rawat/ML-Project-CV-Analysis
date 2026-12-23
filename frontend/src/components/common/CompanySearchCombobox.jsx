import React, { useState, useEffect, useRef } from 'react';
import { FiBriefcase, FiSearch, FiCheck, FiX, FiGlobe } from 'react-icons/fi';
import api from '../../services/api';

const SOURCE_LABELS = {
  greenhouse: { text: 'Greenhouse Live', cls: 'bg-[#E3EDDF] text-[#1E7348]' },
  lever: { text: 'Lever Live', cls: 'bg-[#E3EDDF] text-[#1E7348]' },
  ashby: { text: 'Ashby Live', cls: 'bg-[#E3EDDF] text-[#1E7348]' },
  smartrecruiters: { text: 'SmartRecruiters', cls: 'bg-[#E3EDDF] text-[#1E7348]' },
  workable: { text: 'Workable Live', cls: 'bg-[#E3EDDF] text-[#1E7348]' },
  jsearch: { text: 'Live Jobs API', cls: 'bg-[#E7EDFF] text-[#3569F6]' },
  adzuna: { text: 'Adzuna Jobs', cls: 'bg-[#E7EDFF] text-[#3569F6]' },
  remotive: { text: 'Remotive Live', cls: 'bg-[#E7EDFF] text-[#3569F6]' },
  clearbit: { text: 'Global Directory', cls: 'bg-[#F5F3EF] text-[#525560]' },
  wikidata: { text: 'Wikidata', cls: 'bg-[#F5F3EF] text-[#525560]' },
  github: { text: 'GitHub Org', cls: 'bg-[#F5F3EF] text-[#525560]' },
  cache: { text: 'Cached', cls: 'bg-[#F5F3EF] text-[#525560]' },
  custom: { text: 'Custom Company', cls: 'bg-[#EDE5F5] text-[#6D28D9]' },
};

/**
 * Worldwide Searchable Company Combobox
 * Queries GET /companies/search?q=... with 300ms debounce and always lets users
 * select either a live match or their exact typed company name.
 */
export default function CompanySearchCombobox({
  value = '',
  onChange,
  placeholder = 'Type any company worldwide (e.g. Stripe, Razorpay, Zomato...)',
  inputId = 'company-search-input',
  className = '',
}) {
  const [query, setQuery] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [fetchNote, setFetchNote] = useState('');

  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = (query || '').trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!open || trimmed.length < 1) {
      setSuggestions([]);
      setLoading(false);
      setFetchNote('');
      return undefined;
    }

    setLoading(true);
    setFetchNote('');
    const controller = new AbortController();

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.get('/companies/search', {
          params: { q: trimmed, limit: 8 },
          signal: controller.signal,
          timeout: 15000,
        });
        const list = Array.isArray(res.data?.companies) ? res.data.companies : [];
        setSuggestions(list);
        if (list.length === 0) {
          setFetchNote('No directory match — press Enter or click below to use your typed company.');
        }
      } catch (err) {
        if (err.name !== 'AbortError' && err.name !== 'CanceledError') {
          setSuggestions([]);
          setFetchNote('Live directory offline — using custom company name directly.');
        }
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(debounceRef.current);
      controller.abort();
    };
  }, [query, open]);

  const trimmed = (query || '').trim();
  const hasExactMatch = suggestions.some(
    (s) => s.name?.trim().toLowerCase() === trimmed.toLowerCase()
  );

  const items = hasExactMatch || !trimmed
    ? suggestions
    : [
        ...suggestions,
        { name: trimmed, domain: '', source: 'custom', isCustomOption: true },
      ];

  const selectCompany = (companyName) => {
    const clean = (companyName || '').trim();
    setQuery(clean);
    onChange?.(clean);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown') setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? Math.max(0, items.length - 1) : prev - 1));
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && items[activeIndex]) {
        e.preventDefault();
        selectCompany(items[activeIndex].name);
      } else if (trimmed) {
        e.preventDefault();
        selectCompany(trimmed);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`} style={{ zIndex: open ? 60 : 1 }}>
      <div className="relative flex items-center">
        <FiBriefcase
          size={15}
          className="absolute left-3.5 text-[#525560] pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            onChange?.(val);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full bg-white border border-[#101114]/14 rounded-xl pl-9 pr-14 py-2.5 text-sm text-[#101114] placeholder-[#787B87] focus:outline-none focus:border-[#3569F6] focus:ring-2 focus:ring-[#3569F6]/20 transition"
        />
        <div className="absolute right-2.5 flex items-center gap-1.5">
          {loading && (
            <span
              aria-label="Searching companies"
              className="w-3.5 h-3.5 border-2 border-[#3569F6]/30 border-t-[#3569F6] rounded-full animate-spin"
            />
          )}
          {query && (
            <button
              type="button"
              onClick={() => selectCompany('')}
              aria-label="Clear company"
              className="p-1 text-[#787B87] hover:text-[#101114] cursor-pointer"
            >
              <FiX size={14} />
            </button>
          )}
          <FiSearch size={14} className="text-[#787B87] pointer-events-none" aria-hidden="true" />
        </div>
      </div>

      {open && (trimmed.length > 0 || fetchNote) && (
        <div
          role="listbox"
          className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-2xl border border-[#101114]/12 shadow-[0_18px_45px_rgba(16,17,20,0.14)] overflow-hidden z-50"
        >
          <div className="max-h-64 overflow-y-auto p-1.5 divide-y divide-[#101114]/5">
            {items.map((item, idx) => {
              const badge = SOURCE_LABELS[item.source] || SOURCE_LABELS.custom;
              const isSelected = value?.trim().toLowerCase() === item.name?.trim().toLowerCase();
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${item.name}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectCompany(item.name)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isHighlighted || isSelected ? 'bg-[#E7EDFF]/60' : 'hover:bg-[#FBF6EF]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#F5F3EF] flex items-center justify-center text-[#3569F6] shrink-0">
                      <FiGlobe size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#101114] truncate">
                        {item.isCustomOption ? `Use "${item.name}"` : item.name}
                      </p>
                      {(item.domain || item.open_roles_count) && (
                        <p className="text-[11px] text-[#787B87] truncate">
                          {item.domain}
                          {item.open_roles_count ? ` · ${item.open_roles_count} live openings` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}>
                      {badge.text}
                    </span>
                    {isSelected && <FiCheck size={14} className="text-[#3569F6]" />}
                  </div>
                </button>
              );
            })}
            {fetchNote && (
              <div className="px-3 py-2 text-[11px] text-[#787B87]">{fetchNote}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
