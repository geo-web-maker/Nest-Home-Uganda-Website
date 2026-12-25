import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GuideScreen } from './GuideScreen';
import { visibleNurseGuideTopics } from './topics';

describe('nurse Guide centre', () => {
  it('filters topics by the required scopes', () => {
    expect(visibleNurseGuideTopics([])).toEqual([]);
    const topics = visibleNurseGuideTopics(['field:use']);
    expect(topics.some((topic) => topic.key === 'mail')).toBe(false);
    expect(topics.some((topic) => topic.key === 'safety')).toBe(false);
    expect(visibleNurseGuideTopics(['field:use', 'mail:use']).some((topic) => topic.key === 'mail')).toBe(true);
    expect(visibleNurseGuideTopics(['field:use', 'sos:send']).some((topic) => topic.key === 'safety')).toBe(true);
  });

  it('assigns stable topic versions for future host-owned progress', () => {
    expect(visibleNurseGuideTopics(['field:use']).every((topic) => topic.version === 1)).toBe(true);
  });

  it('renders help and keeps demo tours unavailable', () => {
    render(<MemoryRouter><GuideScreen scopes={['field:use', 'mail:use', 'sos:send']} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Guide' })).toBeInTheDocument();
    expect(screen.getByText(/practice tours use separate fictional records/i)).toBeInTheDocument();
    expect(screen.getByText(/interactive practice is disabled/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Show me (demo)' }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  });

  it('searches topics by title and summary', () => {
    render(<MemoryRouter><GuideScreen scopes={['field:use', 'mail:use', 'sos:send']} /></MemoryRouter>);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the guide' }), { target: { value: 'timesheets' } });
    expect(screen.getByText('Timesheets')).toBeInTheDocument();
    expect(screen.queryByText('Visit history')).not.toBeInTheDocument();
  });
});
