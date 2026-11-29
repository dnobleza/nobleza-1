import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import Pagination from '../components/admin/Pagination';
import RequestFilters from '../components/admin/RequestFilters';
import RequestsTable from '../components/admin/RequestsTable';
import TableSkeleton from '../components/admin/TableSkeleton';
import { appCardClasses } from '../components/app/cardStyles';
import DashboardError from '../components/dashboard/DashboardError';
import { focusRing } from '../components/landing/focusRing';
import { useApiData } from '../hooks/useApiData';
import { readListQuery, toApiQuery } from '../lib/adminRequestQuery';
import { listAdminRequests } from '../services/adminRequestService';

// Shown instead of the table when this page of results is empty.
function Empty({ text, action, onAction }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-muted-strong">{text}</p>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className={`min-h-11 rounded-full px-4 font-semibold text-primary-deep hover:underline ${focusRing}`}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function AdminRequestsPage() {
  // The address is where the filters live, so a refresh keeps them.
  const [searchParams, setSearchParams] = useSearchParams();
  const query = readListQuery(searchParams);
  const apiQuery = toApiQuery(query);

  // A new function only when the query text changes, so only then do we fetch.
  const load = useCallback(() => listAdminRequests(apiQuery), [apiQuery]);
  const { status, data, error, reload } = useApiData(load);

  // Writes new filters to the address. Anything but a page change goes back
  // to page 1.
  function update(changes, options) {
    setSearchParams(toApiQuery({ ...query, page: 1, ...changes }), options);
  }

  function renderResults() {
    if (status === 'loading') return <TableSkeleton />;
    if (status === 'error') {
      return <DashboardError message={error} onRetry={reload} />;
    }
    if (data.items.length === 0) {
      if (query.page > 1) {
        return (
          <Empty
            text="No requests on this page."
            action="Go to page 1"
            onAction={() => update({})}
          />
        );
      }
      if (query.status || query.search) {
        return (
          <Empty
            text="No requests match these filters."
            action="Clear filters"
            onAction={() => setSearchParams('')}
          />
        );
      }
      return (
        <Empty text="No requests yet. They'll appear here when clients submit them." />
      );
    }
    return (
      <>
        <RequestsTable items={data.items} />
        <Pagination
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          onPageChange={(page) => update({ page })}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold text-navy-deep">Requests</h1>
      <section className={`${appCardClasses} flex flex-col gap-5 p-4 sm:p-6`}>
        <RequestFilters
          status={query.status}
          search={query.search}
          onStatusChange={(value) => update({ status: value })}
          // "replace" keeps each search from adding a back-button step.
          onSearchChange={(search) => update({ search }, { replace: true })}
        />
        {renderResults()}
      </section>
    </div>
  );
}

export default AdminRequestsPage;
