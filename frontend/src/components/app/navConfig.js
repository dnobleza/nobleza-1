import {
  FolderKanban,
  Globe,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
} from 'lucide-react';
import { getSummary } from '../../services/dashboardService';

// The numbers shown beside sidebar items, keyed by the item's address.
async function loadClientCounts() {
  const { counts } = await getSummary();
  return { '/requests': counts.active };
}

// What the sidebar and top bar show for each role. Only list pages that exist.
export const clientNav = {
  root: { label: 'Home', to: '/' },
  startProject: false, // change to true when the /start page is built
  showHelp: true,
  showBell: true,
  badge: null,
  loadCounts: loadClientCounts,
  sections: [
    {
      label: 'Menu',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        {
          to: '/requests',
          label: 'My requests',
          icon: FolderKanban,
          matchChildren: true,
        },
      ],
    },
  ],
};

export const adminNav = {
  root: { label: 'Admin', to: '/admin' },
  startProject: false,
  showHelp: false,
  showBell: false,
  badge: 'Admin',
  sections: [
    {
      label: 'Admin',
      items: [
        { to: '/admin', label: 'Overview', icon: LayoutGrid },
        // matchChildren: also "current" on pages below it, like one request.
        {
          to: '/admin/requests',
          label: 'Requests',
          icon: Inbox,
          matchChildren: true,
        },
      ],
    },
    {
      label: 'Site',
      items: [{ to: '/', label: 'View landing page', icon: Globe }],
    },
  ],
};
