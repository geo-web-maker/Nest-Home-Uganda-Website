/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
export const READY_TIMEOUT_MS = 45_000;
/** A tour key that opens the practice app with no tour card. */
export const FREE_ROAM = 'free';
export type FrameMessage = {
  source: 'nest-demo';
  session: string;
  type: 'ready' | 'tour-started' | 'section-done' | 'tour-ended' | 'exit-requested' | 'failed';
  reason?: string;
  section?: { key: string; version: number; skipped: number; missing: number };
};
export type HostMessage = {
  source: 'nest-demo';
  session: string;
  type: 'start-tour';
  tour: string;
  name: string;
  scopes: string[];
  isSuperadmin?: boolean;
  /** Tour keys that are closed to this person. */
  closed?: string[];
};

const SESSION_PATTERN = /^[a-f0-9]{32,64}$/;

/**
 * Accept messages only from the exact frame window. The frame supplies the first nonce.
 * A sandboxed frame has no origin of its own and arrives as "null".
 */
export function readFrameMessage(
  event: MessageEvent,
  peer: Window | null,
  session: string | null,
  types: readonly FrameMessage['type'][],
): FrameMessage | null {
  if (!peer || event.source !== peer || (event.origin !== window.location.origin && event.origin !== 'null')) return null;
  const data = event.data as Partial<FrameMessage> | null;
  if (data?.source !== 'nest-demo' || typeof data.session !== 'string'
    || !SESSION_PATTERN.test(data.session) || (session !== null && data.session !== session)
    || !types.includes(data.type as FrameMessage['type'])) return null;
  return data as FrameMessage;
}

/** The child accepts commands only from its exact parent, origin and frame session. */
export function readHostMessage(
  event: MessageEvent,
  parent: Window,
  parentOrigin: string,
  session: string,
): HostMessage | null {
  if (!parentOrigin || event.source !== parent || event.origin !== parentOrigin) return null;
  const data = event.data as Partial<HostMessage> | null;
  if (data?.source !== 'nest-demo' || data.type !== 'start-tour' || data.session !== session
    || typeof data.tour !== 'string' || data.tour.length > 128
    || typeof data.name !== 'string' || data.name.length > 100
    || !Array.isArray(data.scopes) || data.scopes.length > 100
    || !data.scopes.every((scope) => typeof scope === 'string' && scope.length > 0 && scope.length <= 128)
    || (data.isSuperadmin !== undefined && typeof data.isSuperadmin !== 'boolean')
    || (data.closed !== undefined && (!Array.isArray(data.closed) || data.closed.length > 200
      || !data.closed.every((key) => typeof key === 'string' && key.length <= 128)))) return null;
  return data as HostMessage;
}
