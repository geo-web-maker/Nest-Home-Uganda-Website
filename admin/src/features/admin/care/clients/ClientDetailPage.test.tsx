import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { ClientDetailPage } from './ClientDetailPage';

vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ user: { scopes: ['clients:read', 'clients:write', 'places:read', 'places:write', 'carecfg:read', 'agreements:read'], is_superadmin: false } }),
}));
vi.mock('@shared/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/lib/api/client')>();
  return { ...actual, apiClient: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } };
});

function setup() {
  return render(<MemoryRouter initialEntries={['/admin/care/clients/client-000001']}>
    <Routes><Route path="/admin/care/clients/:id" element={<ClientDetailPage />} /></Routes>
  </MemoryRouter>);
}

const client = { id: 'client-000001', display_name: 'Amina N.', notes_for_nurse: 'Call on arrival', photo_allowed: true, photo_required: 'departure', photo_guidance_text: 'Avoid faces of visitors.', patient_type: 'Mama' as const, agreement_id: 'agreement-000001', patient_overrides: { language: 'Luganda' } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.get).mockImplementation(async (path) => {
    if (path === '/admin/care/clients/client-000001') return client as never;
    if (path.endsWith('/places')) return { items: [{ id: 'place-000001', label: 'Home', address_text: 'Kampala', lat: 0.31, lng: 32.58, radius_m: 150 }] } as never;
    if (path.endsWith('/stays')) return { items: [{ id: 'stay-000001', place_id: 'place-000001', starts_on: '2026-10-01', ends_on: null }] } as never;
    if (path === '/admin/care/settings') return { items: [{ id: 'care.map_tile_url', value: '' }] } as never;
    if (path === '/admin/agreements') return { items: [{ id: 'agreement-000001', reference: 'AGR-001', status: 'completed', patient_name: 'Amina N.' }] } as never;
    return { items: [] } as never;
  });
  vi.mocked(apiClient.patch).mockResolvedValue({} as never);
  vi.mocked(apiClient.post).mockResolvedValue({} as never);
});

describe('ClientDetailPage', () => {
  it('loads client notes, photo policy, place details and preserved stay history', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Amina N.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Notes for nurse')).toHaveValue('Call on arrival');
    expect(screen.getByLabelText('Required photo evidence')).toHaveValue('departure');
    expect(screen.getByText('Avoid faces of visitors.')).toBeInTheDocument();
    expect(screen.getByLabelText('Patient type')).toHaveValue('Mama');
    expect(screen.getByLabelText('Completed agreement (source of patient details)')).toHaveValue('agreement-000001');
    expect(screen.getByLabelText('Patient detail overrides (JSON object)')).toHaveValue(JSON.stringify({ language: 'Luganda' }, null, 2));
    expect(await screen.findByText('Kampala')).toBeInTheDocument();
    expect(screen.getByText(/2026-10-01/)).toBeInTheDocument();
  });

  it('saves photo/notes policy to the client endpoint rather than a local-only setting', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('heading', { name: 'Amina N.' });
    await user.clear(screen.getByLabelText('Notes for nurse'));
    await user.type(screen.getByLabelText('Notes for nurse'), 'Ring the bell');
    await user.click(screen.getByRole('button', { name: 'Save client details' }));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/admin/care/clients/client-000001', expect.objectContaining({ notes_for_nurse: 'Ring the bell', photo_required: 'departure', patient_type: 'Mama', agreement_id: 'agreement-000001', patient_overrides: { language: 'Luganda' } })));
  });

  it('keeps the location editor closed until Add location or Edit is chosen', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Kampala');
    expect(screen.queryByLabelText(/^Place label/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add location' }));
    expect(screen.getByLabelText(/^Place label/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText(/^Place label/)).not.toBeInTheDocument();
  });

  it('offers quick place actions: edit, move here, make primary, open in maps', async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockImplementation(async (path) => {
      if (path === '/admin/care/clients/client-000001') return client as never;
      if (path.endsWith('/places')) return { items: [
        { id: 'place-000001', label: 'Home', address_text: 'Kampala', lat: 0.31, lng: 32.58, radius_m: 150, is_primary: true },
        { id: 'place-000002', label: 'Daughter house', address_text: 'Entebbe', lat: 0.05, lng: 32.46, radius_m: 150, is_primary: false },
      ] } as never;
      if (path.endsWith('/stays')) return { items: [{ id: 'stay-000001', place_id: 'place-000001', starts_on: '2026-10-01', ends_on: null }] } as never;
      return { items: [] } as never;
    });
    setup();
    await screen.findByText('Entebbe');
    expect(screen.getAllByRole('link', { name: 'Open in Maps' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Make primary' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Move client here' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Make primary' }));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/admin/care/places/place-000002', { is_primary: true }));
    await user.click(screen.getByRole('button', { name: 'Move client here' }));
    expect(screen.getByLabelText(/^New place/)).toHaveValue('place-000002');
  });
});
