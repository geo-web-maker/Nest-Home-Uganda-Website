// TODO(gen-types): replace with generated types
export type JobPublicDetail = {
  id: string;
  title: string;
  department: 'clinical' | 'care' | 'admin' | 'other';
  department_label?: string;
  /** False when the application form must leave out the professional registration section. */
  registration_section?: boolean;
  location: string;
  type: 'full_time' | 'part_time' | 'contract';
  description: string;
  requirements: string;
  closes_on: string | null;
  registration_required: boolean;
};
