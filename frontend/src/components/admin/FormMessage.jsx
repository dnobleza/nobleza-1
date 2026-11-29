// The result of a save: { type: 'ok' | 'error', text }, or null for nothing.
function FormMessage({ message }) {
  if (message?.type === 'error') {
    // role="alert" is read out right away.
    return (
      <p
        role="alert"
        className="rounded-lg border border-danger bg-surface px-4 py-3 text-sm font-medium text-danger"
      >
        {message.text}
      </p>
    );
  }
  // role="status" is read out politely. It stays on the page even when empty,
  // so screen readers notice when text appears in it.
  return (
    <p role="status" className="text-sm font-semibold text-success-text">
      {message?.text}
    </p>
  );
}

export default FormMessage;
