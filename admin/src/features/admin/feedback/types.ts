export type QuestionType =
  | 'rating'
  | 'score'
  | 'yes_no'
  | 'single_choice'
  | 'multi_choice'
  | 'short_text'
  | 'long_text';

export const QUESTION_TYPES: readonly QuestionType[] = [
  'rating',
  'score',
  'yes_no',
  'single_choice',
  'multi_choice',
  'short_text',
  'long_text',
];

export type FormStatus = 'draft' | 'open' | 'closed';

export type Question = {
  id: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[];
};

export type FormListItem = {
  id: string;
  title: string;
  slug: string;
  status: FormStatus;
  anonymous: boolean;
  question_count: number;
  response_count: number;
  created_at: string;
  updated_at: string;
};

export type FormDetail = FormListItem & {
  description: string;
  thank_you: string;
  questions: Question[];
  /** Full public link built by the server; empty until the public site URL is configured there. */
  public_url: string;
};

/** What the server accepts. A question without an id is new. */
export type FormInput = {
  title: string;
  description: string;
  thank_you: string;
  status: FormStatus;
  anonymous: boolean;
  questions: Array<Omit<Question, 'id'> & { id?: string }>;
};

export type StandardQuestion = {
  key: string;
  type: QuestionType;
  text: string;
  options: string[];
};

export type QuestionSummary = {
  question_id: string;
  type: QuestionType;
  text: string;
  answered: number;
  average: number | null;
  counts: Record<string, number>;
  recent_text: string[];
};

export type FormSummary = {
  form_id: string;
  total: number;
  last_response_at: string | null;
  questions: QuestionSummary[];
  nps: number | null;
};

export type ResponseItem = {
  id: string;
  created_at: string;
  client_id: string | null;
  client_name: string | null;
  answers: Array<{ question_id: string; value: string | number | string[] }>;
};

export type Paged<T> = { items: T[]; total: number; page: number; page_size: number };

export type Invite = {
  id: string;
  client_id: string;
  client_name: string;
  token: string;
  /** Full link built by the server; empty until the public site URL is configured there. */
  link: string;
  created_at: string;
  used_at: string | null;
};

export type ClientOption = { id: string; display_name: string };
