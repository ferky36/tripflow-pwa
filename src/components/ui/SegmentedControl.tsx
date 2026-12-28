import { useId } from 'react';
import { m } from 'motion/react';
import { SPRING_TAB } from '../../motion/presets';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: SegmentedControlProps<T>) {
  const groupId = useId();

  return (
    <div
      role="tablist"
      className={`grid p-1 rounded-[var(--radius-md)] ${className}`}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        background: 'var(--bg-subtle)',
      }}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className="relative z-0 min-h-[38px] px-2 rounded-[var(--radius-sm)] text-xs font-semibold cursor-pointer transition-colors focus-ring-visible"
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
          >
            {active && (
              <m.span
                layoutId={`seg-${groupId}`}
                transition={SPRING_TAB}
                className="absolute inset-0 rounded-[var(--radius-sm)] -z-10"
                style={{
                  background: 'var(--bg-surface)',
                  boxShadow: 'var(--shadow-sm)',
                }}
              />
            )}
            <span className="truncate block">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
