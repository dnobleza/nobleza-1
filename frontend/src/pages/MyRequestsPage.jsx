import { useSearchParams } from 'react-router-dom';
import { appCardClasses } from '../components/app/cardStyles';
import { clientNav } from '../components/app/navConfig';
import DashboardError from '../components/dashboard/DashboardError';
import EmptyDashboard from '../components/dashboard/EmptyDashboard';
import { focusRing } from '../components/landing/focusRing';
import MyRequestsList from '../components/requests/MyRequestsList';
import RequestFilterTabs from '../components/requests/RequestFilterTabs';
import RequestsSkeleton from '../components/requests/RequestsSkeleton';
import { useApiData } from '../hooks/useApiData';
import {
  countByFilter,
  filterRequests,
  readFilter,
} from '../lib/requestFilters';
import { listRequests } from '../services/dashboardService';

// 50 is the most the API gives, and it has no paging yet, so someone with more
// requests sees the 50 updated most recently. It lives outside the component so
// it stays the same function every time.
const loadMyRequests = () => listRequests({ limit: 50 });

function MyRequestsPage() {
  // The filter lives in the address, so refresh and Back keep it.
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = readFilter(searchParams.get('filter'));
  const { status, data, error, reload } = useApiData(loadMyRequests);

  function changeFilter(key) {
    setSearchParams(key === 'all' ? {} : { filter: key });
  }

  function renderContent() {
    if (status === 'loading') return <RequestsSkeleton />;
    if (status === 'error') {
      return <DashboardError message={error} onRetry={reload} />;
    }

    const { requests } = data;
    if (requests.length === 0) {
      return <EmptyDashboard canStartProject={clientNav.startProject} />;
    }

    const shown = filterRequests(requests, filter);
    return (
      <section className={`${appCardClasses} flex flex-col gap-4 p-4 sm:p-6`}>
        <RequestFilterTabs
          value={filter}
          counts={countByFilter(requests)}
          onChange={changeFilter}
        />
        {shown.length > 0 ? (
          <MyRequestsList requests={shown} />
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-muted-strong">No requests in this group.</p>
            <button
              type="button"
              onClick={() => changeFilter('all')}
              className={`min-h-11 rounded-full px-4 font-semibold text-primary-deep hover:underline ${focusRing}`}
            >
              Show all
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold text-navy-deep">My requests</h1>
      {renderContent()}
    </div>
  );
}

export default MyRequestsPage;
