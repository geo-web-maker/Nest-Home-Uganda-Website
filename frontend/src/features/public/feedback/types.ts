export type QuestionType =
  | 'rating'
  | 'score'
  | 'yes_no'
  | 'single_choice'
  | 'multi_choice'
  | 'short_text'
  | 'long_text';

export type PublicQuestion = {
  id: string;
  type: QuestionType;
  text: string;
  required: boolean;
  options: string[];
};

export type PublicForm = {
  slug: string;
  anonymous: boolean;
  personal: boolean;
  title: string;
  description: string;
  thank_you: string;
  questions: PublicQuestion[];
};

export type AnswerValue = string | number | string[];
