import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { loadDashboard } from '../services/dashboardService';

// A "hook" is a function that holds React state, so a page can stay simple.
// Returns { status: 'loading' | 'error' | 'ready', data, error, retry }.
export function useDashboardData() {
  const { logout } = useAuth();
  // Which try we are on. Changing it runs the effect below again.
  const [attempt, setAttempt] = useState(0);
  // The answer, tagged with the try it belongs to.
  const [result, setResult] = useState(null);

  useEffect(() => {
    // Becomes true when this run is out of date (page left, or retried).
    let ignore = false;

    loadDashboard().then(
      (data) => {
        if (!ignore) setResult({ attempt, status: 'ready', data });
      },
      (err) => {
        if (ignore) return;
        // 401 = the token is no good. logout() forgets it, and RequireRole
        // then sends the user to /login.
        if (err.status === 401) {
          logout();
          return;
        }
        setResult({ attempt, status: 'error', error: err.message });
      },
    );

    // React calls this "cleanup" before the next run and when leaving the page.
    return () => {
      ignore = true;
    };
  }, [attempt, logout]);

  function retry() {
    setAttempt(attempt + 1);
  }

  // No answer yet for the current try means we are still loading.
  if (result?.attempt !== attempt) return { status: 'loading', retry };
  return { ...result, retry };
}
