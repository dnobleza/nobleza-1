// A client can type anything into a link field. A "javascript:..." address would
// run code when clicked, so only web addresses become clickable.
export function isSafeLink(text) {
  try {
    // URL is built in. It throws when the text is not a full address.
    const { protocol } = new URL(text);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
