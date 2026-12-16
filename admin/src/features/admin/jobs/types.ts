// TODO(gen-types): replace with generated types
export type LocalizedText = Record<string, string>;
export type JobType = 'full_time' | 'part_time' | 'contract';
export type JobDepartment = 'clinical' | 'care' | 'admin' | 'other';
export type JobAdmin = {
  id: string;
  title: LocalizedText;
  department: JobDepartment;
  department_label?: string;
  registration_section?: boolean | null;
  location: string;
  type: JobType;
  description: LocalizedText;
  requirements: LocalizedText;
  closes_on: string | null;
  registration_required: boolean;
  show_closing: boolean;
  published: boolean;
  closed_at: string | null;
  applicants_count: number;
  created_at?: string;
  updated_at?: string;
};
export type JobInput = {
  title: string;
  department: JobDepartment;
  department_label: string;
  /** Only for the "other" department: true shows the registration section, false hides it, null = not answered yet. */
  registration_section: boolean | null;
  location: string;
  type: JobType;
  description: string;
  requirements: string;
  closes_on: string | null;
  registration_required: boolean;
  show_closing: boolean;
  published: boolean;
};
export type JobPage = { items: JobAdmin[]; total: number; page: number; page_size: number };
