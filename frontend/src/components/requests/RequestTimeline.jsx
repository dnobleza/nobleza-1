import { formatDateTime } from '../../lib/dates';
import { STATUS_LABELS } from '../../lib/requestStatus';
import { appCardClasses } from '../app/cardStyles';

function describe({ fromStatus, toStatus }) {
  // The first row has no "from". A submitted draft has "draft", which has no label.
  const from = STATUS_LABELS[fromStatus];
  const to = STATUS_LABELS[toStatus];
  return from ? `Moved from ${from} to ${to}` : to;
}

// history arrives oldest first.
function RequestTimeline({ history }) {
  // filter() makes a new list without draft rows, so reverse() is safe on it.
  const newestFirst = history
    .filter((row) => STATUS_LABELS[row.toStatus])
    .reverse();

  return (
    <section className={`${appCardClasses} p-6`}>
      <h2 className="text-xl font-bold text-navy-deep">History</h2>
      <ol
        aria-label="Request history"
        className="mt-4 flex flex-col gap-4 border-l-2 border-line-cool pl-4"
      >
        {newestFirst.map((row) => (
          <li key={row.id}>
            <p className="font-semibold text-ink">{describe(row)}</p>
            <p className="text-sm text-muted-strong">
              <time dateTime={row.createdAt}>
                {formatDateTime(row.createdAt)}
              </time>
            </p>
            {row.note && (
              <div className="mt-1 rounded-xl bg-primary-tint p-3 text-sm text-ink">
                <p className="font-semibold text-navy-deep">
                  Note from Codehaus
                </p>
                <p className="break-words whitespace-pre-line">{row.note}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default RequestTimeline;
