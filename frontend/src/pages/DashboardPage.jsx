import { clientNav } from '../components/app/navConfig';
import DashboardError from '../components/dashboard/DashboardError';
import DashboardSkeleton from '../components/dashboard/DashboardSkeleton';
import EmptyDashboard from '../components/dashboard/EmptyDashboard';
import FeaturedProject from '../components/dashboard/FeaturedProject';
import GreetingCard from '../components/dashboard/GreetingCard';
import RecentUpdates from '../components/dashboard/RecentUpdates';
import RequestList from '../components/dashboard/RequestList';
import SummaryCards from '../components/dashboard/SummaryCards';
import { useAuth } from '../context/useAuth';
import { useDashboardData } from '../hooks/useDashboardData';
import { getFirstName } from '../lib/names';

function DashboardPage() {
  const { user } = useAuth();
  const { status, data, error, retry } = useDashboardData();
  // A client with no requests gets the welcome card instead of the sections.
  const isEmpty = status === 'ready' && data.summary.counts.total === 0;

  return (
    <div className="flex flex-col gap-6">
      {/* The empty card has its own mascot, and we allow one per screen. */}
      <GreetingCard
        firstName={getFirstName(user.name)}
        showMascot={!isEmpty}
      />

      {status === 'loading' && <DashboardSkeleton />}
      {status === 'error' && (
        <DashboardError message={error} onRetry={retry} />
      )}
      {isEmpty && <EmptyDashboard canStartProject={clientNav.startProject} />}

      {status === 'ready' && !isEmpty && (
        // <> </> groups several elements without adding a <div>.
        <>
          <SummaryCards counts={data.summary.counts} />
          {/* No featured card when nothing is active. */}
          {data.featured && <FeaturedProject request={data.featured} />}
          {/* Two columns (62% / 38%) only on wide screens. */}
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
            <RequestList requests={data.requests} />
            <RecentUpdates updates={data.summary.recentUpdates} />
          </div>
        </>
      )}
    </div>
  );
}

export default DashboardPage;
