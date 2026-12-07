import type { RouteRecord } from 'vite-react-ssg';
import { FeedbackPage } from './FeedbackPage';

// Client-rendered: forms are made in the admin, so there is nothing to pre-render.
export const feedbackRoute: RouteRecord = {
  path: 'feedback/:slug',
  Component: FeedbackPage,
  entry: 'src/features/public/feedback/FeedbackPage.tsx',
};
