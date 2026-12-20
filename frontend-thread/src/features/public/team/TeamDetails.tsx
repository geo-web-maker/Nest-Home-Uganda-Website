import { useEffect, useRef } from 'react';
import { Button } from '../../../components/ui/Button';
import { teamPhotoUrl } from './teamPhoto';
import type { TeamMemberPublic } from './types';
import styles from './TeamPage.module.css';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

type Props = { member: TeamMemberPublic; closeLabel: string; onClose: () => void };

export function TeamDetails({ member, closeLabel, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  }, []);
  const photo = teamPhotoUrl(member.photo_media_id);
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="team-detail-name" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.dialogBody}>
        {photo && <img className={styles.dialogPhoto} src={photo} alt={member.name} />}
        <h2 id="team-detail-name">{member.name}</h2>
        <p className={styles.dialogRole}>{[member.role, member.qualification].filter(Boolean).join(' · ')}</p>
        {member.bio && <p className={styles.dialogBio}>{member.bio}</p>}
        <ButtonGroup flush><Button variant="outline" onClick={onClose}>{closeLabel}</Button></ButtonGroup>
      </div>
    </dialog>
  );
}
