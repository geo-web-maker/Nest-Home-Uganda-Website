import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ApplicationForm } from './ApplicationForm';
const jobs = [
  {
    id: 'job1',
    title: 'Registered Nurse',
    department: 'clinical' as const,
    location: 'Kampala',
    type: 'full_time' as const,
    description: 'client to supply',
    requirements: 'client to supply',
    closes_on: null,
    registration_required: true,
  },
];
function setup() {
  return render(
    <MemoryRouter>
      <ApplicationForm jobs={jobs} selectedJobId="job1" />
    </MemoryRouter>,
  );
}
function fillAvailability() {
  fireEvent.change(screen.getByLabelText(/^Availability and expected start/), {
    target: { value: 'Immediately' },
  });
}
function fillEducation() {
  fireEvent.change(screen.getByLabelText(/^Level/), { target: { value: 'uce' } });
  fireEvent.change(screen.getByLabelText(/^School or institution/), {
    target: { value: 'Kololo SS' },
  });
  fireEvent.change(screen.getByLabelText(/^Year completed/), { target: { value: '2015' } });
}
const adminJob = {
  ...jobs[0]!,
  id: 'job2',
  title: 'Office Assistant',
  department: 'admin' as const,
  registration_required: false,
  registration_section: false,
};
const otherJob = {
  ...jobs[0]!,
  id: 'job3',
  title: 'Pharmacist',
  department: 'other' as const,
  department_label: 'Pharmacy',
  registration_required: false,
  registration_section: true,
};
function setupWith(selectedJobId: string | null) {
  return render(
    <MemoryRouter>
      <ApplicationForm jobs={[...jobs, adminJob, otherJob]} selectedJobId={selectedJobId} />
    </MemoryRouter>,
  );
}
describe('ApplicationForm', () => {
  it('leaves out the registration section for roles that do not need it', () => {
    setupWith('job2');
    expect(screen.queryByText('Professional registration')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Professional registration number/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Licence expiry date/)).not.toBeInTheDocument();
  });
  it('shows the registration section for clinical roles and for other departments that include it', () => {
    const first = setupWith('job1');
    expect(screen.getByLabelText(/^Professional registration number/)).toBeInTheDocument();
    first.unmount();
    setupWith('job3');
    expect(screen.getByLabelText(/^Professional registration number/)).toBeInTheDocument();
  });
  it('keeps the optional registration section when no role is chosen', () => {
    setupWith(null);
    expect(screen.getByLabelText(/^Professional registration number/)).toBeInTheDocument();
  });
  it('renders all required applicant fields', () => {
    setup();
    expect(screen.getByLabelText(/^Full name/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Phone/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^CV/)).toBeInTheDocument();
  });
  it('requires a qualification before submitting', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Qualification 1: choose a level.');
  });
  it('rejects a file above the size limit', async () => {
    setup();
    const file = new File(['x'], 'cv.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(screen.getByLabelText(/^CV/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The file must be smaller than 5 MB.',
    );
  });
  it('requires professional registration for clinical jobs', async () => {
    setup();
    fillEducation();
    const file = new File(['x'], 'cv.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/^CV/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/professional registration number/);
  });
  it('submits multipart data and announces success', async () => {
    const file = new File(['cv'], 'cv.pdf', { type: 'application/pdf' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 201 })));
    setup();
    fillEducation();
    fireEvent.change(screen.getByLabelText(/^Full name/), { target: { value: 'Mary Atim' } });
    fireEvent.change(screen.getByLabelText(/^Phone/), { target: { value: '0787 499 988' } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'mary@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Professional registration number/), {
      target: { value: 'RN-1' },
    });
    fireEvent.change(screen.getByLabelText(/^Area of residence/), { target: { value: 'Kampala' } });
    fireEvent.change(screen.getByLabelText(/^Availability and expected start/), {
      // one of the fixed start choices
      target: { value: 'Immediately' },
    });
    fireEvent.change(screen.getByLabelText(/^CV/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    await waitFor(() => expect(screen.getByText(/Application received/)).toBeInTheDocument());
    vi.unstubAllGlobals();
  });
  it('sends the hidden honeypot field with the application', async () => {
    const file = new File(['cv'], 'cv.pdf', { type: 'application/pdf' });
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    setup();
    fillEducation();
    fillAvailability();
    fireEvent.change(screen.getByLabelText('Leave this field empty'), {
      target: { value: 'http://spam.example' },
    });
    fireEvent.change(screen.getByLabelText(/^Professional registration number/), {
      target: { value: 'RN-1' },
    });
    fireEvent.change(screen.getByLabelText(/^CV/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    expect(sent.get('website')).toBe('http://spam.example');
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not send the application/);
    vi.unstubAllGlobals();
  });
  it('sends an empty honeypot for a real visitor', async () => {
    const file = new File(['cv'], 'cv.pdf', { type: 'application/pdf' });
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    setup();
    fillEducation();
    fillAvailability();
    fireEvent.change(screen.getByLabelText(/^Professional registration number/), {
      target: { value: 'RN-1' },
    });
    fireEvent.change(screen.getByLabelText(/^CV/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send application' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect((fetchMock.mock.calls[0]?.[1]?.body as FormData).get('website')).toBe('');
    vi.unstubAllGlobals();
  });

  it('adds qualifications and experience on request', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Add qualification' }));
    expect(screen.getAllByLabelText(/^Level/)).toHaveLength(2);
    expect(screen.queryByLabelText(/^Employer/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add experience' }));
    expect(screen.getByLabelText(/^Employer/)).toBeInTheDocument();
  });
  it('falls back to a text box for area when no areas are known', () => {
    setup();
    expect((screen.getByLabelText(/^Area of residence/) as HTMLElement).tagName).toBe('INPUT');
  });
  it('has no datalist, which looked empty on phones', () => {
    const { container } = setup();
    expect(container.querySelector('datalist')).toBeNull();
  });
  it('lets the visitor tick optional shifts', () => {
    setup();
    const nights = screen.getByRole('button', { name: 'Nights' });
    fireEvent.click(nights);
    expect(nights).toHaveAttribute('aria-pressed', 'true');
  });
});
