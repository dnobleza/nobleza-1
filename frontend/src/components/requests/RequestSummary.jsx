import { formatLongDate } from '../../lib/dates';
import {
  PROJECT_TYPE_LABELS,
  formatBudget,
  shortReference,
} from '../../lib/requestStatus';
import { appCardClasses } from '../app/cardStyles';
import StatusBadge from '../StatusBadge';

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-muted-strong">{label}</dt>
      <dd className="font-semibold break-words text-ink">{children}</dd>
    </div>
  );
}

function RequestSummary({ request }) {
  return (
    <section className={`${appCardClasses} p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 text-3xl font-bold break-words text-navy-deep">
          {request.title}
        </h1>
        <StatusBadge status={request.status} />
      </div>
      {/* <dl> is a list of "name: value" pairs. */}
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Fact label="Type">{PROJECT_TYPE_LABELS[request.projectType]}</Fact>
        <Fact label="Budget">
          {formatBudget(request.budgetRange, request.budgetPhp)}
        </Fact>
        <Fact label="Target date">
          {request.targetDeadline
            ? formatLongDate(request.targetDeadline)
            : 'Not set'}
        </Fact>
        <Fact label="Submitted">{formatLongDate(request.createdAt)}</Fact>
        <Fact label="Reference">{shortReference(request.id)}</Fact>
      </dl>
    </section>
  );
}

export default RequestSummary;
