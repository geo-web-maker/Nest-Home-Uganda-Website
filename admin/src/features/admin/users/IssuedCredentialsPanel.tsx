import { useState } from 'react';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import type { Issued } from './types';
import type { Translate } from './userManagementShared';
import styles from './UsersPage.module.css';

export function IssuedCredentialsPanel({
  issued,
  copied,
  t,
  onCopied,
  onDismiss,
}: {
  issued: { name: string } & Issued;
  copied: boolean;
  t: Translate;
  onCopied: () => void;
  onDismiss: () => void;
}) {
  const [linkCopied, setLinkCopied] = useState(false);
  const copyPassword = () => {
    void navigator.clipboard?.writeText(issued.temp_password ?? '').then(onCopied);
  };
  const copyLink = () => {
    void navigator.clipboard?.writeText(issued.link ?? '').then(() => setLinkCopied(true));
  };

  return (
    <section className={styles.editor} aria-live="polite">
      <h2>{t('users.issuedHeading', { name: issued.name })}</h2>
      {Object.entries(issued.delivered ?? {}).map(([channel, state]) => (
        <p key={channel} role={state === 'failed' ? 'alert' : undefined}>
          {t(`users.delivery.${channel}`)}: {t(`users.outcome.${state}`)}
        </p>
      ))}
      {issued.link ? (
        <>
          <Field
            label={t('users.issuedLink')}
            value={issued.link}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <p>{t('users.issuedLinkNote')}</p>
          <ButtonGroup spaced>
            <Button type="button" variant="outline" onClick={copyLink}>
              {linkCopied ? t('users.copied') : t('users.copyLink')}
            </Button>
          </ButtonGroup>
        </>
      ) : null}
      {issued.temp_password ? (
        <>
          <Field
            label={t('users.issuedTemp')}
            value={issued.temp_password}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <p>{t('users.issuedTempNote')}</p>
          <ButtonGroup spaced>
            <Button type="button" variant="outline" onClick={copyPassword}>
              {copied ? t('users.copied') : t('users.copy')}
            </Button>
          </ButtonGroup>
        </>
      ) : null}
      <ButtonGroup spaced>
        <Button type="button" onClick={onDismiss}>
          {t('users.dismiss')}
        </Button>
      </ButtonGroup>
    </section>
  );
}
