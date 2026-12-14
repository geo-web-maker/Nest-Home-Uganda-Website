import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { ImageUploadField } from './ImageUploadField';

vi.mock('@shared/lib/api/client', () => ({ apiClient: { post: vi.fn() } }));

describe('ImageUploadField', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uploads an accepted image and returns its media ID', async () => {
    const onChange = vi.fn();
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      id: 'media-123',
      public_url: '/api/v1/public/media/media-123',
      mime: 'image/png',
      size_bytes: 8,
    });
    render(<ImageUploadField label="Thumbnail image" value="" valueKind="id" canUpload onChange={onChange} />);

    const file = new File(['png-data'], 'thumbnail.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Choose image'), { target: { files: [file] } });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('media-123'));
    expect(apiClient.post).toHaveBeenCalledWith('/admin/media', expect.any(FormData));
  });

  it('rejects unsupported files before sending a request', () => {
    render(<ImageUploadField label="Hero image" value="" valueKind="url" canUpload onChange={vi.fn()} />);
    const file = new File(['svg'], 'image.svg', { type: 'image/svg+xml' });
    fireEvent.change(screen.getByLabelText('Choose image'), { target: { files: [file] } });

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a JPG, PNG or WebP image.');
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
