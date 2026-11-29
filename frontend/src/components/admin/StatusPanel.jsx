import { useState } from 'react';
import { adminNextStatuses } from '../../lib/requestTransitions';
import { STATUS_LABELS } from '../../lib/requestStatus';
import { appCardClasses } from '../app/cardStyles';
import FormMessage from './FormMessage';
import { fieldClasses, saveButtonClasses } from './formStyles';

const MAX_NOTE = 1000;
const BLOCKED_TEXT =
  "That change isn't allowed from the request's current status. We reloaded it so you see the latest status.";

// onSave(status, note) returns a Promise that fails if the save failed.
// refreshing is true while the page is loading the request again.
function StatusPanel({ status, refreshing, onSave }) {
  const [choice, setChoice] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const options = adminNextStatuses(status);
  // After the status changes, the old choice may not be offered any more.
  const selected = options.includes(choice) ? choice : options[0];

  async function handleSubmit(event) {
    // Stops the browser from reloading the page, its default for a form.
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await onSave(selected, note);
      setNote('');
      setMessage({
        type: 'ok',
        text: `Status changed to ${STATUS_LABELS[selected]}.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.status === 409 ? BLOCKED_TEXT : err.message,
      });
    } finally {
      // "finally" runs whether it worked or not.
      setSaving(false);
    }
  }

  return (
    <section className={`${appCardClasses} flex flex-col gap-4 p-6`}>
      <h2 className="text-xl font-bold text-navy-deep">Change status</h2>

      {options.length === 0 ? (
        <p className="text-muted-strong">
          This request is {STATUS_LABELS[status]}. No more changes.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-semibold text-ink">
            New status
            <select
              value={selected}
              onChange={(event) => setChoice(event.target.value)}
              className={`h-12 ${fieldClasses} py-0`}
            >
              {options.map((option) => (
                <option key={option} value={option}>
                  {STATUS_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="status-note" className="font-semibold text-ink">
              Note to client (optional)
            </label>
            <textarea
              id="status-note"
              rows={3}
              maxLength={MAX_NOTE}
              value={note}
              readOnly={saving}
              onChange={(event) => setNote(event.target.value)}
              aria-describedby="status-note-hint"
              className={fieldClasses}
            />
            <p id="status-note-hint" className="text-muted-strong">
              The client can read this. {note.length}/{MAX_NOTE}
            </p>
          </div>
          <button
            type="submit"
            disabled={saving || refreshing}
            className={saveButtonClasses}
          >
            {saving ? 'Saving…' : 'Save status'}
          </button>
        </form>
      )}

      {/* Outside the form, so it stays when the new status is final. */}
      <FormMessage message={message} />
    </section>
  );
}

export default StatusPanel;
