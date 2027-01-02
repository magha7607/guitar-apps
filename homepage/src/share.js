// Native share sheet when available, otherwise copy the link.
// Resolves to 'shared' | 'cancelled' | 'copied' | 'manual'.
export async function shareLink(data, nav) {
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare(data))) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Any other failure falls through to copying.
    }
  }
  try {
    await nav.clipboard.writeText(data.url);
    return 'copied';
  } catch {
    return 'manual';
  }
}
