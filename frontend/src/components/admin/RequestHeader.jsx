import { formatLongDate } from '../../lib/dates';
import { BUDGET_LABELS, PROJECT_TYPE_LABELS } from '../../lib/requestStatus';
import { appCardClasses } from '../app/cardStyles';
import { focusRing } from '../landing/focusRing';
import StatusBadge from '../StatusBadge';

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-muted-strong">{label}</dt>
      <dd className="font-semibold break-words text-ink">{children}</dd>
    </div>
  );
}

function RequestHeader({ request }) {
  const { client } = request;
  let budget = BUDGET_LABELS[request.budgetRange];
  // budgetPhp is optional: the exact amount the client typed.
  if (request.budgetPhp !== null) {
    budget += ` (₱${request.budgetPhp.toLocaleString('en-US')})`;
  }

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
        <Fact label="Client">{client.name}</Fact>
        <Fact label="Email">
          <a
            href={`mailto:${client.email}`}
            className={`rounded text-primary-deep hover:underline ${focusRing}`}
          >
            {client.email}
          </a>
        </Fact>
        {client.mobileNumber && (
          <Fact label="Mobile">{client.mobileNumber}</Fact>
        )}
        <Fact label="Type">{PROJECT_TYPE_LABELS[request.projectType]}</Fact>
        <Fact label="Budget">{budget}</Fact>
        <Fact label="Target date">
          {request.targetDeadline
            ? formatLongDate(request.targetDeadline)
            : 'Not set'}
        </Fact>
        <Fact label="Submitted">{formatLongDate(request.createdAt)}</Fact>
      </dl>
    </section>
  );
}

export default RequestHeader;
