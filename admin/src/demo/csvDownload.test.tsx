// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VisitReportFilters } from '../features/admin/care/CareScreenAuxiliaryForms';

vi.mock('../shared/guide/isDemo', () => ({ isDemo: () => true }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Download CSV in practice', () => {
  it('announces that downloads are off and does not leave the frame', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const notice = vi.fn();
    window.addEventListener('nest-demo:disabled', notice);
    const noop = () => undefined;
    render(<VisitReportFilters nurseId="" onNurseIdChange={noop} clientId="" onClientIdChange={noop} from="" onFromChange={noop} to="" onToChange={noop} canExport onPreview={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(assign).not.toHaveBeenCalled();
    expect(notice).toHaveBeenCalledOnce();
    window.removeEventListener('nest-demo:disabled', notice);
  });
});
