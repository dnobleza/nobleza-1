import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { focusRing } from '../landing/focusRing';

// "Home / My requests / Booking app". trail is a list of { label, to }.
// The last one is the page we are on, so it is not a link.
// This sits on the cool-gray page, so only darker text.
function Breadcrumb({ trail }) {
  const current = trail[trail.length - 1];
  // slice(0, -1) is every item except the last one.
  const parents = trail.slice(0, -1);
  // Three levels do not fit on a phone, so only the current page shows there.
  // "max-sm:hidden" = hidden below 640px.
  const parentClass = parents.length > 1 ? 'max-sm:hidden' : '';

  return (
    <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
      <ol className="flex items-center gap-2">
        {parents.map(({ label, to }) => (
          // Fragment groups two <li> without adding an element, and takes a key.
          <Fragment key={to}>
            <li className={`whitespace-nowrap ${parentClass}`}>
              <Link
                to={to}
                className={`rounded text-muted-strong hover:underline ${focusRing}`}
              >
                {label}
              </Link>
            </li>
            <li aria-hidden="true" className={`text-muted-strong ${parentClass}`}>
              /
            </li>
          </Fragment>
        ))}
        <li aria-current="page" className="truncate font-semibold text-navy-deep">
          {current.label}
        </li>
      </ol>
    </nav>
  );
}

export default Breadcrumb;
