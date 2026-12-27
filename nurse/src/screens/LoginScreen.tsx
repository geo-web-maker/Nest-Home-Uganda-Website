import { useEffect, type FormEvent } from 'react';
import { useTurnstile } from '../components/useTurnstile';
import { copy } from '../copy';
import { Banner } from '../ui/Banner';
import { Card } from '../ui/Card';
import { PasswordField } from '../ui/PasswordField';
import { PillButton } from '../ui/PillButton';
import { MARK_CROSS, MARK_LEAVES, MARK_PETALS, MARK_VIEWBOX } from '../ui/markPaths';

type Props = { identifier: string; password: string; busy: boolean; online: boolean; errorMessage?: string; showContinueWithAdmin?: boolean; onContinueWithAdmin?: () => void; onIdentifier: (value: string) => void; onPassword: (value: string) => void; onSubmit: (event: FormEvent, turnstileToken?: string) => void };
export function LoginScreen({ identifier, password, busy, online, errorMessage, showContinueWithAdmin, onContinueWithAdmin, onIdentifier, onPassword, onSubmit }: Props) {
  const turnstile = useTurnstile();
  const { reset } = turnstile;
  // A token works once, so draw a new one after a failed attempt.
  useEffect(() => { if (errorMessage) reset(); }, [errorMessage, busy, reset]);
  return <section className="login-screen" aria-labelledby="login-heading">
    <Card className="login-panel mk-login-panel">
      <div className="login-mark" aria-hidden="true"><svg viewBox={MARK_VIEWBOX} width="48" height="53" focusable="false">
        <path fill="#08675F" d={MARK_LEAVES} />
        <path fill="#08675F" d={MARK_CROSS} />
        {MARK_PETALS.map((petal) => <path key={petal.fill} fill={petal.fill} d={petal.d} />)}
      </svg></div>
      <h1 id="login-heading">{copy.login.heading}</h1>
      <p className="login-subtitle">{copy.login.subtitle}</p>
      {!online && <Banner tone="warn">{copy.login.offline}</Banner>}
      {errorMessage && <Banner tone="warn" role="alert">{errorMessage}</Banner>}
      <form onSubmit={(event) => onSubmit(event, turnstile.token || undefined)}>
        <label htmlFor="identifier">{copy.login.identifier}</label>
        <input id="identifier" autoComplete="username" value={identifier} onChange={(event) => onIdentifier(event.target.value)} required />
        <PasswordField id="password" label={copy.login.password} autoComplete="current-password" value={password} onChange={onPassword} />
        {turnstile.widget}
        <PillButton type="submit" tone="gold" disabled={busy || !online || turnstile.blocked} size="full">{busy ? copy.login.working : copy.login.submit}</PillButton>
      </form>
      {showContinueWithAdmin && onContinueWithAdmin && <PillButton type="button" tone="ghost" onClick={onContinueWithAdmin}>{copy.login.continueWithAdmin}</PillButton>}
      <p className="forgot-password"><span>{copy.login.forgotPassword}</span><small>{copy.login.forgotPasswordHelp}</small></p>
    </Card>
  </section>;
}
