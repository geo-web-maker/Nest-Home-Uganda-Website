/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
export type GuideAdvanceEvent = 'click' | 'focus' | 'input' | 'change';

export type GuideTourStep = {
  anchor?: string;
  path?: string;
  title: string;
  body: string;
  scopes?: readonly string[];
  advance?: { event: GuideAdvanceEvent };
  tryIt?: true;
};

export type GuideTourDefinition = {
  key: string;
  version: number;
  path: string;
  scopes?: readonly string[];
  steps: readonly GuideTourStep[];
};
