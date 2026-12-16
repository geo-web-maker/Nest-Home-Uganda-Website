/** True for empty text or the old "client to supply" filler, so it is never shown to visitors. */
export function isPlaceholderText(value?: string | null): boolean {
  const text = (value ?? '').trim().toLowerCase();
  return text === '' || text === 'client to supply';
}
