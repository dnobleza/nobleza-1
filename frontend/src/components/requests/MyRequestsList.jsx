import { Link } from 'react-router-dom';
import { formatRelative } from '../../lib/dates';
import { PROJECT_TYPE_LABELS } from '../../lib/requestStatus';
import { focusRing } from '../landing/focusRing';
import StatusBadge from '../StatusBadge';
import StepProgress from '../StepProgress';

function MyRequestsList({ requests }) {
  return (
    <ul
      aria-label="Requests"
      className="divide-y divide-line-cool border-t border-line-cool"
    >
      {requests.map((request) => (
        // On phones the title takes a full line; progress and badge wrap.
        <li
          key={request.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4"
        >
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <h2 className="font-semibold break-words">
              <Link
                to={`/requests/${request.id}`}
                className={`rounded text-ink hover:text-primary-deep hover:underline ${focusRing}`}
              >
                {request.title}
              </Link>
            </h2>
            <p className="text-sm text-muted-strong">
              {PROJECT_TYPE_LABELS[request.projectType]} · updated{' '}
              {formatRelative(request.updatedAt)}
            </p>
          </div>
          <div className="w-32">
            <StepProgress
              status={request.status}
              lastStep={request.lastStep}
            />
          </div>
          <div className="flex flex-1 justify-end sm:w-28 sm:flex-none">
            <StatusBadge status={request.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default MyRequestsList;
