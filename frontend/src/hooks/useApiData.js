import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';

// Runs an API call and keeps track of how it is going.
// "load" is a function that returns a Promise. Wrap it in useCallback, so it
// only becomes a "new function" when what it asks for changes.
// Returns { status: 'loading' | 'error' | 'ready', data, error, errorStatus,
// refreshing, reload }.
export function useApiData(load) {
  const { logout } = useAuth();
  // Which try we are on. Changing it runs the effect below again.
  const [attempt, setAttempt] = useState(0);
  // The answer, tagged with the call and the try it belongs to.
  const [result, setResult] = useState(null);

  useEffect(() => {
    // Becomes true when this run is out of date.
    let ignore = false;

    load().then(
      (data) => {
        if (!ignore) setResult({ load, attempt, status: 'ready', data });
      },
      (err) => {
        if (ignore) return;
        // 401 = the token is no good. RequireRole then shows /login.
        if (err.status === 401) {
          logout();
          return;
        }
        setResult({
          load,
          attempt,
          status: 'error',
          error: err.message,
          errorStatus: err.status,
        });
      },
    );

    return () => {
      ignore = true;
    };
  }, [load, attempt, logout]);

  function reload() {
    setAttempt((current) => current + 1);
  }

  const refreshing = result?.attempt !== attempt;
  // Never show the answer to a different call. For the same call, good data
  // stays on screen while it reloads, but an old error does not.
  const usable =
    result?.load === load && (result.status === 'ready' || !refreshing);

  if (!usable) return { status: 'loading', refreshing: true, reload };
  return { ...result, refreshing, reload };
}
