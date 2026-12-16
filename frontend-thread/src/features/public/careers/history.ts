export const LEVELS = [
  ['uce', 'UCE (O-level)'],
  ['uace', 'UACE (A-level)'],
  ['certificate', 'Certificate'],
  ['diploma', 'Diploma'],
  ['bachelor', "Bachelor's degree"],
  ['postgraduate', 'Postgraduate'],
  ['short_course', 'Short course or training (first aid, CPR, dementia care)'],
  ['other', 'Other'],
] as const;

export const MAX_ENTRIES = 10;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

export type Education = {
  key: number;
  level: string;
  institution: string;
  year: string;
  course: string;
  result: string;
  subjects: string;
  file: File | null;
};
export type Experience = {
  key: number;
  employer: string;
  role: string;
  start: string;
  end: string;
  current: boolean;
  description: string;
};

let nextKey = 0;
export const newEducation = (): Education => ({
  key: ++nextKey,
  level: '',
  institution: '',
  year: '',
  course: '',
  result: '',
  subjects: '',
  file: null,
});
export const newExperience = (): Experience => ({
  key: ++nextKey,
  employer: '',
  role: '',
  start: '',
  end: '',
  current: false,
  description: '',
});

export const needsCourse = (level: string) => level !== '' && level !== 'uce' && level !== 'uace';

export const resultLabel = (level: string) =>
  level === 'uce'
    ? 'Aggregate or division (optional)'
    : level === 'uace'
      ? 'Principal and subsidiary passes, or points (optional)'
      : 'Class or grade (optional)';

/** Returns the first problem in plain words, or an empty string. */
export function historyProblem(education: Education[], experience: Experience[]): string {
  const year = new Date().getFullYear();
  for (const [index, entry] of education.entries()) {
    const name = `Qualification ${index + 1}`;
    if (!entry.level) return `${name}: choose a level.`;
    if (entry.institution.trim().length < 2) return `${name}: enter the school or institution.`;
    if (!(Number(entry.year) >= 1950 && Number(entry.year) <= year))
      return `${name}: enter the year completed.`;
    if (needsCourse(entry.level) && !entry.course.trim()) return `${name}: enter the course name.`;
    if (entry.file && entry.file.size > MAX_FILE_BYTES)
      return `${name}: the file must be smaller than 5 MB.`;
    if (entry.file && !/\.(pdf|doc|docx|jpe?g|png)$/i.test(entry.file.name))
      return `${name}: choose a PDF, Word, JPG or PNG file.`;
  }
  for (const [index, entry] of experience.entries()) {
    const name = `Experience ${index + 1}`;
    if (entry.employer.trim().length < 2) return `${name}: enter the employer.`;
    if (entry.role.trim().length < 2) return `${name}: enter your role.`;
    if (!entry.start || (!entry.current && !entry.end))
      return `${name}: enter the start and end month.`;
    if (!entry.current && entry.end < entry.start)
      return `${name}: the end month is before the start month.`;
  }
  return '';
}

/** Adds the two lists and the certificate files to the form data. */
export function appendHistory(body: FormData, education: Education[], experience: Experience[]) {
  let fileIndex = 0;
  const rows = education.map(({ key: _key, file, year, ...entry }) => {
    if (file) body.append('education_files', file);
    return {
      ...entry,
      year: Number(year),
      course: needsCourse(entry.level) ? entry.course : '',
      subjects: entry.level === 'uce' ? entry.subjects : '',
      file_index: file ? fileIndex++ : null,
    };
  });
  body.append('education', JSON.stringify(rows));
  body.append(
    'experience',
    JSON.stringify(experience.map(({ key: _key, ...entry }) => entry)),
  );
}
