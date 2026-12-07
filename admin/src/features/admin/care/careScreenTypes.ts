/* eslint-disable @typescript-eslint/no-explicit-any */
export type CareRow = Record<string, any>;
export type CareAction = (
  path: string,
  body?: CareRow,
  method?: 'post' | 'patch' | 'put',
) => Promise<void>;

export type AuditFilters = {
  actor: string;
  entity: string;
  entityId: string;
  from: string;
  to: string;
  severity: string;
  eventType: string;
  source: string;
  outcome: string;
  cursor: string;
};
