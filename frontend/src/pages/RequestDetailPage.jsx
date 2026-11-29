import { useCallback, useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { appCardClasses } from '../components/app/cardStyles';
import DashboardError from '../components/dashboard/DashboardError';
import { focusRing } from '../components/landing/focusRing';
import RequestDetailSkeleton from '../components/requests/RequestDetailSkeleton';
import RequestSummary from '../components/requests/RequestSummary';
import RequestTimeline from '../components/requests/RequestTimeline';
import SubmittedDetails from '../components/requests/SubmittedDetails';
import Stepper from '../components/Stepper';
import { useApiData } from '../hooks/useApiData';
import { getRequest } from '../services/dashboardService';

const LINK_CLASSES = `inline-flex min-h-11 items-center gap-2 self-start rounded font-semibold text-primary-deep hover:underline ${focusRing}`;

function RequestDetailPage() {
  // The ":id" part of the address.
  const { id } = useParams();
  const load = useCallback(() => getRequest(id), [id]);
  const { status, data, error, errorStatus, reload } = useApiData(load);

  // AppLayout hands this down so we can name the page in the breadcrumb.
  // "?." means: if there is no context, give undefined instead of crashing.
  const setPageTitle = useOutletContext()?.setPageTitle;
  const title = data?.request.title;

  useEffect(() => {
    setPageTitle?.(title);
    // Cleanup: forget the title when leaving the page.
    return () => setPageTitle?.(undefined);
  }, [title, setPageTitle]);

  function renderContent() {
    if (status === 'loading') return <RequestDetailSkeleton />;
    if (status === 'error') {
      // 404 = not yours or gone. 400 = the address does not hold a real id.
      if (errorStatus === 404 || errorStatus === 400) {
        return (
          <section className={`${appCardClasses} flex flex-col gap-2 p-8`}>
            <h1 className="text-2xl font-bold text-navy-deep">
              Request not found
            </h1>
            <p className="text-muted-strong">
              This request doesn&apos;t exist or isn&apos;t yours.
            </p>
            <Link to="/requests" className={LINK_CLASSES}>
              Back to My requests
            </Link>
          </section>
        );
      }
      return <DashboardError message={error} onRetry={reload} />;
    }

    const { request } = data;
    return (
      <>
        <RequestSummary request={request} />
        <section className={`${appCardClasses} p-6`}>
          <Stepper status={request.status} history={request.history} />
        </section>
        <SubmittedDetails request={request} />
        <RequestTimeline history={request.history} />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/requests" className={LINK_CLASSES}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        My requests
      </Link>
      {renderContent()}
    </div>
  );
}

export default RequestDetailPage;
