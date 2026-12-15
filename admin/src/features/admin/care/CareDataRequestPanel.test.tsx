import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CareDataRequestPanel } from './components/CareScreenPanels';

const clients = [
  { id: 'c2', display_name: 'Zawadi N.' },
  { id: 'c1', display_name: 'Amina K.' },
];

describe('data request client picker', () => {
  it('lists clients by name with their ID, sorted by name', () => {
    render(<CareDataRequestPanel clientId="" clients={clients} selected={null} onClientIdChange={() => {}} onPreview={() => {}} />);
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Choose a client', 'Amina K. (c1)', 'Zawadi N. (c2)']);
  });

  it('keeps Preview export off until a client is chosen, then shows the chosen client ID', async () => {
    const onPreview = vi.fn();
    const { rerender } = render(<CareDataRequestPanel clientId="" clients={clients} selected={null} onClientIdChange={() => {}} onPreview={onPreview} />);
    expect(screen.getByRole('button', { name: 'Preview export' })).toBeDisabled();
    rerender(<CareDataRequestPanel clientId="c1" clients={clients} selected={null} onClientIdChange={() => {}} onPreview={onPreview} />);
    expect(screen.getByText('c1', { selector: 'code' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Preview export' }));
    expect(onPreview).toHaveBeenCalledTimes(1);
  });

  it('reports the chosen id through onClientIdChange', async () => {
    const onChange = vi.fn();
    render(<CareDataRequestPanel clientId="" clients={clients} selected={null} onClientIdChange={onChange} onPreview={() => {}} />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Client' }), 'c2');
    expect(onChange).toHaveBeenCalledWith('c2');
  });

  it('says there are no clients when the list is empty', () => {
    render(<CareDataRequestPanel clientId="" clients={[]} selected={null} onClientIdChange={() => {}} onPreview={() => {}} />);
    expect(screen.getByRole('option', { name: 'No clients yet' })).toBeInTheDocument();
  });

  it('falls back to typing an ID when the client list could not load', () => {
    render(<CareDataRequestPanel clientId="" clients={[]} clientsFailed selected={null} onClientIdChange={() => {}} onPreview={() => {}} />);
    expect(screen.getByRole('textbox', { name: 'Client ID' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/could not be loaded/i);
  });
});
