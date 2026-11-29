import { FILTERS } from '../../lib/requestFilters';
import { focusRing } from '../landing/focusRing';

// Toggle buttons. aria-pressed tells screen readers which one is on.
function RequestFilterTabs({ value, counts, onChange }) {
  return (
    <div
      role="group"
      aria-label="Filter by status"
      className="flex flex-wrap gap-2"
    >
      {FILTERS.map(({ key, label }) => {
        const pressed = key === value;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(key)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${focusRing} ${
              pressed
                ? 'border-transparent bg-primary-soft text-primary-deep'
                : 'border-line-cool text-muted-strong hover:bg-surface-alt'
            }`}
          >
            {label} ({counts[key]})
          </button>
        );
      })}
    </div>
  );
}

export default RequestFilterTabs;
