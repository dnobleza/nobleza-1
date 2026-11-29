import { focusRing } from '../landing/focusRing';

const BUTTON = `min-h-11 rounded-full border border-line-cool bg-surface px-4 font-semibold text-navy-deep hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

// page, pageSize and total come straight from the API.
function Pagination({ page, pageSize, total, onPageChange }) {
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-muted-strong">
        Showing {first}–{last} of {total}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={BUTTON}
        >
          Previous
        </button>
        <button
          type="button"
          aria-label="Next page"
          disabled={last >= total}
          onClick={() => onPageChange(page + 1)}
          className={BUTTON}
        >
          Next
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
