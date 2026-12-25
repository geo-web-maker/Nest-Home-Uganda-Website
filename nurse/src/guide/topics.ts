import { NURSE_GUIDE_TOPICS } from './copy';
import { hasGuideScopes } from './scopes';
import type { NurseGuideTopic } from './types';

export function visibleNurseGuideTopics(scopes: readonly string[]): NurseGuideTopic[] {
  return NURSE_GUIDE_TOPICS.filter((topic) => hasGuideScopes(scopes, topic.scopes));
}
