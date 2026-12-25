export type NurseGuideTopic = {
  key: string;
  version: number;
  group: string;
  title: string;
  summary: string;
  steps: readonly string[];
  path: string;
  scopes: readonly string[];
  tip?: string;
};
