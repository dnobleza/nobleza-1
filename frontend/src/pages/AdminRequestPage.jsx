import { useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import HistoryTimeline from '../components/admin/HistoryTimeline';
import NotesPanel from '../components/admin/NotesPanel';
import RequestDetails from '../components/admin/RequestDetails';
import RequestHeader from '../components/admin/RequestHeader';
import StatusPanel from '../components/admin/StatusPanel';
import TableSkeleton from '../components/admin/TableSkeleton';
import { appCardClasses } from '../components/app/cardStyles';
import DashboardError from '../components/dashboard/DashboardError';
import { focusRing } from '../components/landing/focusRing';
import Stepper from '../components/Stepper';
import { useAuth } from '../context/useAuth';
import { useApiData } from '../hooks/useApiData';
import {
  changeRequestStatus,
  getAdminRequest,
  saveAdminNotes,
} from '../services/adminRequestService';

function AdminRequestPage() {
  // The ":id" part of the address.
  const { id } = useParams();
  const { logout } = useAuth();
  const load = useCallback(() => getAdminRequest(id), [id]);
  const { status, data, error, errorStatus, refreshing, reload } =
    useApiData(load);

  // Runs one save, then asks for the request again, so the page only shows
  // what the database has. The error is passed on for the panel to show.
  async function save(change) {
    try {
      await change();
      reload();
    } catch (err) {
      if (err.status === 401) logout();
      // 409: it was moved by someone else, so what we show is out of date.
      if (err.status === 409) reload();
      throw err;
    }
  }

  function renderContent() {
    if (status === 'loading') {
      return <TableSkeleton label="Loading request…" />;
    }
    if (status === 'error') {
      // 400 means the address does not even hold a real id.
      if (errorStatus === 404 || errorStatus === 400) {
        return (
          <section className={`${appCardClasses} p-8`}>
            <h1 className="text-2xl font-bold text-navy-deep">
              Request not found
            </h1>
          </section>
        );
      }
      return <DashboardError message={error} onRetry={reload} />;
    }

    const { request } = data;
    return (
      <>
        <RequestHeader request={request} />
        <section className={`${appCardClasses} p-6`}>
          <Stepper status={request.status} history={request.history} />
        </section>
        {/* Two columns on wide screens, one on small ones. */}
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <StatusPanel
            status={request.status}
            refreshing={refreshing}
            onSave={(next, note) =>
              save(() => changeRequestStatus(id, next, note))
            }
          />
          <NotesPanel
            adminNotes={request.adminNotes}
            onSave={(text) => save(() => saveAdminNotes(id, text))}
          />
        </div>
        <RequestDetails request={request} />
        <HistoryTimeline history={request.history} />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/admin/requests"
        className={`inline-flex min-h-11 items-center gap-2 self-start rounded font-semibold text-primary-deep hover:underline ${focusRing}`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All requests
      </Link>
      {renderContent()}
    </div>
  );
}

export default AdminRequestPage;
