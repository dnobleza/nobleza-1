import { Link } from 'react-router-dom';
import { formatLongDate, formatRelative } from '../../lib/dates';
import { getInitials } from '../../lib/names';
import { BUDGET_LABELS, PROJECT_TYPE_LABELS } from '../../lib/requestStatus';
import { focusRing } from '../landing/focusRing';
import StatusBadge from '../StatusBadge';

const COLUMNS = [
  'Request',
  'Client',
  'Type',
  'Budget',
  'Status',
  'Updated',
  'Manage',
];

function RequestsTable({ items }) {
  return (
    // On narrow screens only the table scrolls sideways, not the whole page.
    <div className="relative overflow-x-auto">
      <table className="w-full text-left text-sm">
        {/* The caption is the table's name for screen readers. */}
        <caption className="sr-only">All requests</caption>
        <thead>
          <tr className="border-b border-line-cool">
            {COLUMNS.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-3 py-3 font-semibold text-muted-strong"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-cool">
          {items.map((item) => (
            <tr key={item.id}>
              <td className="min-w-40 px-3 py-3 font-semibold text-ink">
                {item.title}
              </td>
              <td className="px-3 py-3">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-deep"
                  >
                    {getInitials(item.client.name)}
                  </span>
                  {item.client.name}
                </span>
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                {PROJECT_TYPE_LABELS[item.projectType]}
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                {BUDGET_LABELS[item.budgetRange]}
              </td>
              <td className="px-3 py-3">
                <StatusBadge status={item.status} />
              </td>
              <td className="px-3 py-3 whitespace-nowrap">
                <time
                  dateTime={item.updatedAt}
                  title={formatLongDate(item.updatedAt)}
                >
                  {formatRelative(item.updatedAt)}
                </time>
              </td>
              <td className="px-3 py-3">
                <Link
                  to={`/admin/requests/${item.id}`}
                  className={`inline-flex min-h-11 items-center rounded font-semibold text-primary-deep hover:underline ${focusRing}`}
                >
                  {/* Screen readers hear which request this link is for. */}
                  Manage <span className="sr-only">{item.title}</span>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default RequestsTable;
