import { useEffect, useState } from 'react';
import { MAX_SEARCH } from '../../lib/adminRequestQuery';
import { STATUS_LABELS } from '../../lib/requestStatus';
import { focusRing } from '../landing/focusRing';

// How long typing must stop before we search.
const DEBOUNCE_MS = 300;

// "All" first, then one chip per status. '' means no filter.
const CHIPS = [['', 'All'], ...Object.entries(STATUS_LABELS)];

function RequestFilters({ status, search, onStatusChange, onSearchChange }) {
  // What is in the box right now. "search" is what was last searched for.
  const [text, setText] = useState(search);
  const [lastSearch, setLastSearch] = useState(search);

  // The address changed some other way (back button, Clear filters), so the
  // box must follow. React allows setting state here, while drawing, when we
  // compare with the previous value like this.
  if (search !== lastSearch) {
    setLastSearch(search);
    // Leave the box alone if it already says this, apart from spaces.
    if (search !== text.trim()) setText(search);
  }

  // Debounce: start a timer; if another key arrives first, the cleanup cancels
  // it and a new one starts.
  useEffect(() => {
    if (text.trim() === search) return undefined;
    const timer = setTimeout(() => onSearchChange(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, search, onSearchChange]);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
        Search by title or client
        <input
          type="search"
          value={text}
          maxLength={MAX_SEARCH}
          onChange={(event) => setText(event.target.value)}
          className={`h-11 w-full max-w-sm rounded-xl border border-line bg-surface px-3 font-normal ${focusRing}`}
        />
      </label>
      <div
        role="group"
        aria-label="Filter by status"
        className="flex flex-wrap gap-2"
      >
        {CHIPS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => onStatusChange(value)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${focusRing} ${
              status === value
                ? 'border-primary bg-primary-soft text-primary-deep'
                : 'border-line-cool bg-surface text-muted-strong hover:bg-surface-alt'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default RequestFilters;
