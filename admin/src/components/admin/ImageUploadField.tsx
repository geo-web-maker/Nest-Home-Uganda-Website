import { useState, type ChangeEvent } from 'react';
import { apiClient } from '@shared/lib/api/client';
import { Button } from '@shared/components/ui/Button';
import styles from './ImageUploadField.module.css';
import { friendlyError } from '../../admin-native/connection';
import { apiAssetUrl } from '../../admin-native/apiAssetUrl';

type UploadedMedia = { id: string; public_url: string; mime: string; size_bytes: number };

type Props = {
  label: string;
  value: string;
  valueKind: 'id' | 'url';
  disabled?: boolean;
  canUpload: boolean;
  onChange: (value: string) => void;
};

/** Uploads an image to the public media bucket and writes either its media ID or URL to the content form. */
export function ImageUploadField({ label, value, valueKind, disabled = false, canUpload, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const previewUrl = value
    ? valueKind === 'url'
      ? apiAssetUrl(value)
      : apiAssetUrl(`/api/v1/public/media/${encodeURIComponent(value)}`)
    : '';

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Choose an image that is 10 MB or smaller.');
      return;
    }
    if (!canUpload) {
      setError('Your account needs media:write permission to upload images.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('alt_text_en', label);
      const media = await apiClient.post<UploadedMedia>('/admin/media', body);
      onChange(valueKind === 'url' ? media.public_url : media.id);
    } catch (reason) {
      setError(friendlyError(reason, 'The image could not be uploaded.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      {previewUrl ? (
        <div className={styles.preview}>
          <img src={previewUrl} alt={`Preview of ${label.toLowerCase()}`} loading="lazy" />
          <Button type="button" variant="danger-outline" size="compact" disabled={disabled || busy} onClick={() => onChange('')}>Remove image</Button>
        </div>
      ) : <p className={styles.empty}>No image selected.</p>}
      <label className={styles.upload}>
        <span>{busy ? 'Uploading image…' : 'Choose image'}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || busy || !canUpload} onChange={(event) => void upload(event)} />
      </label>
      <small className={styles.help}>JPG, PNG or WebP, up to 10 MB.</small>
      {!canUpload && <small className={styles.help}>Uploading requires media:write permission.</small>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
