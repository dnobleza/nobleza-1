import { useState } from 'react';
import { Lock } from 'lucide-react';
import { appCardClasses } from '../app/cardStyles';
import FormMessage from './FormMessage';
import { fieldClasses, saveButtonClasses } from './formStyles';

const MAX_NOTES = 5000;

// adminNotes is text or null. onSave(text) returns a Promise.
function NotesPanel({ adminNotes, onSave }) {
  const [text, setText] = useState(adminNotes ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await onSave(text);
      // The backend trims the text, so show what it stored.
      setText(text.trim());
      setMessage({ type: 'ok', text: 'Notes saved.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${appCardClasses} p-6`}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <h2 id="notes-heading" className="text-xl font-bold text-navy-deep">
          Private notes
        </h2>
        <p
          id="notes-hint"
          className="flex items-center gap-2 text-sm font-semibold text-muted-strong"
        >
          <Lock aria-hidden="true" className="size-4" />
          Only you can see this
        </p>
        <textarea
          rows={5}
          maxLength={MAX_NOTES}
          value={text}
          readOnly={saving}
          onChange={(event) => setText(event.target.value)}
          // Named by the heading, described by the hint.
          aria-labelledby="notes-heading"
          aria-describedby="notes-hint"
          className={`text-sm ${fieldClasses}`}
        />
        <p className="text-sm text-muted-strong">
          {text.length}/{MAX_NOTES}
        </p>
        <button type="submit" disabled={saving} className={saveButtonClasses}>
          {saving ? 'Saving…' : 'Save notes'}
        </button>
        <FormMessage message={message} />
      </form>
    </section>
  );
}

export default NotesPanel;
