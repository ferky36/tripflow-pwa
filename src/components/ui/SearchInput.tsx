import React, { useEffect, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (debouncedValue: string) => void;
  placeholder?: string;
  debounceMs?: number;
  loading?: boolean;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Cari...',
  debounceMs = 250,
  loading = false,
  className = '',
}) => {
  const [localValue, setLocalValue] = useState(value);
  const [prevPropValue, setPrevPropValue] = useState(value);

  if (value !== prevPropValue) {
    setPrevPropValue(value);
    setLocalValue(value);
  }

  useEffect(() => {
    if (localValue === value) return;
    const timer = window.setTimeout(() => {
      onChange(localValue);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [localValue, value, debounceMs, onChange]);

  const handleClear = () => {
    setLocalValue('');
    onChange('');
  };

  return (
    <div className={`relative w-full ${className}`}>
      <Search
        className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: 'var(--text-muted)' }}
        aria-hidden="true"
      />
      <input
        type="search"
        enterKeyHint="search"
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field-input !pl-10 !pr-10"
      />
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
        {loading ? (
          <Loader2
            className="w-4 h-4 animate-spin"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
        ) : (
          localValue && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Hapus pencarian"
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-opacity hover:opacity-80 focus-ring-visible"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>
    </div>
  );
};
