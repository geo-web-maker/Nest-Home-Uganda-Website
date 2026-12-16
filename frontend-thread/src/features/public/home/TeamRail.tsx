import { useEffect, useRef } from 'react';
import { Arch } from '../../../components/thread/ThreadParts';
import { teamPhotoUrl } from '../team/teamPhoto';
import type { TeamMemberPublic } from '../team/types';
import styles from './HomePage.module.css';

const SPEED = 24; // pixels per second

/** Slowly scrolls back and forth; pauses while the visitor touches, hovers or focuses it. */
export function TeamRail({ members }: { members: TeamMemberPublic[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const paused = useRef(false);
  useEffect(() => {
    const rail = ref.current;
    if (!rail || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let last = 0;
    let position = rail.scrollLeft;
    let direction = 1;
    const step = (now: number) => {
      const elapsed = last ? Math.min(now - last, 100) / 1000 : 0;
      last = now;
      const max = rail.scrollWidth - rail.clientWidth;
      if (paused.current) position = rail.scrollLeft;
      else if (max > 0) {
        position = Math.min(max, Math.max(0, position + direction * SPEED * elapsed));
        if (position >= max) direction = -1;
        else if (position <= 0) direction = 1;
        rail.scrollLeft = position;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [members.length]);
  const pause = () => { paused.current = true; };
  const resume = () => { paused.current = false; };
  return (
    <ul ref={ref} className={styles.teamRail} tabIndex={0} onPointerEnter={pause} onPointerLeave={resume}
      onPointerDown={pause} onPointerUp={resume} onTouchStart={pause} onTouchEnd={resume} onFocus={pause} onBlur={resume}>
      {members.map((member) => (
        <li key={member.id} className={styles.teamDoor}>
          <Arch src={teamPhotoUrl(member.photo_media_id)} alt={member.name} ratio="3/4" />
          <h3>{member.name}</h3>
          <p>{[member.role, member.qualification].filter(Boolean).join(' · ')}</p>
        </li>
      ))}
    </ul>
  );
}
