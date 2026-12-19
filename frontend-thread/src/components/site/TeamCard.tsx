import styles from './TeamCard.module.css';
import { mediaSrc, mediaSrcSet } from '../../lib/media';

type TeamCardProps = {
  name: string;
  role: string;
  bio?: string;
  photoUrl?: string | null;
  photoAlt?: string;
  placeholderLabel: string;
};

/** Team portrait card. Registration data must never be passed to this component. */
export function TeamCard({ name, role, bio, photoUrl, photoAlt, placeholderLabel }: TeamCardProps) {
  return (
    <article className={styles.card}>
      <div className={styles.photoFrame}>
        {photoUrl ? (
          <img
            className={styles.photo}
            src={mediaSrc(photoUrl, 640)}
            srcSet={mediaSrcSet(photoUrl)}
            sizes="(min-width: 900px) 260px, 45vw"
            alt={photoAlt ?? `${name}, ${role}`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className={styles.placeholder} aria-label={placeholderLabel}>
            {placeholderLabel}
          </span>
        )}
      </div>
      <h3 className={styles.name}>{name}</h3>
      <p className={styles.role}>{role}</p>
      {bio ? <p className={styles.bio}>{bio}</p> : null}
    </article>
  );
}
