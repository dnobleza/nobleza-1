import { Link } from 'react-router-dom';
import mascot from '../../assets/mascot/pilandok-welcome.webp';
import { appCardClasses } from '../app/cardStyles';
import { focusRing } from '../landing/focusRing';

// Shown to a client who has no requests yet.
function EmptyDashboard({ canStartProject }) {
  return (
    <section
      className={`${appCardClasses} flex flex-col items-center gap-4 p-8 text-center`}
    >
      <img src={mascot} alt="" className="h-40 w-auto" />
      <h2 className="text-xl font-bold text-navy-deep">
        Start your first project
      </h2>
      <p className="text-muted-strong">
        Tell us what you need and we&apos;ll take it from there.
      </p>
      {/* Hidden until the /start page exists. */}
      {canStartProject && (
        <Link
          to="/start"
          className={`flex h-11 items-center rounded-full bg-accent-strong px-6 font-bold text-white transition-colors duration-150 hover:bg-accent-strong-hover ${focusRing}`}
        >
          Start a project
        </Link>
      )}
    </section>
  );
}

export default EmptyDashboard;
