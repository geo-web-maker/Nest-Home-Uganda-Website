import { useTurnstile } from '../../../components/ui/Turnstile';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { FieldErrors } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ChoiceField } from '../../../components/ui/ChoiceField';
import { Field } from '../../../components/ui/Field';
import { plainWhatsappUrl } from '../../../lib/whatsapp';
import type { BookingCopy } from '../../../locales/en/booking';
import { BookingError } from './bookingApi';
import type { BookingResult } from './bookingApi';
import styles from './BookingForm.module.css';
import { NOTE_MAX, RELATIONSHIPS, START_OPTIONS, createBookingSchema } from './bookingSchema';
import type { BookingPayload, BookingValues } from './bookingSchema';
import { BookingServiceSelector } from './BookingServiceSelector';
import { ButtonGroup } from '../../../components/ui/ButtonGroup';

export type BookingFormProps = {
  copy: BookingCopy;
  /** Published services, in display order. */
  services: ReadonlyArray<{ id: string; name: string }>;
  /** Short form for a service page: the service is preselected, so email, care list, start date and note are hidden. */
  compact?: boolean;
  /** Shortest form, for the contact page: name, phone, one care choice, area. The note sits behind a link. */
  simple?: boolean;
  /** forms.who_options: which relationships to offer (default: all). */
  whoOptions?: readonly string[];
  /** forms.start_options: which start times to offer (default: all). */
  startOptions?: readonly string[];
  /** Pre-selected on a service page. */
  preselectedServiceIds?: string[];
  /** Suggestions for the area field (the Areas list). Free text stays allowed. */
  areaSuggestions?: string[];
  /** business.whatsapp, digits only. */
  whatsappDigits: string;
  /** e.g. `tel:+256787499988` */
  callHref: string;
  /** forms.open_whatsapp_after */
  openWhatsappAfter?: boolean;
  /** Sends the enquiry. Throw `BookingError` on failure. */
  submit: (payload: BookingPayload, client?: undefined, turnstileToken?: string) => Promise<BookingResult>;
  /** Called when a visitor taps a Call or WhatsApp button (click tracking). */
  onContactClick?: (channel: 'call' | 'whatsapp') => void;
};

type Phase = 'editing' | 'sending' | 'sent' | 'failed' | 'rate_limited';

export function BookingForm({
  copy,
  compact = false,
  simple = false,
  whoOptions,
  startOptions,
  services,
  preselectedServiceIds = [],
  areaSuggestions = [],
  whatsappDigits,
  callHref,
  openWhatsappAfter = false,
  submit,
  onContactClick,
}: BookingFormProps) {
  const schema = useMemo(() => createBookingSchema(copy.errors, simple), [copy.errors, simple]);
  const [phase, setPhase] = useState<Phase>('editing');
  const [result, setResult] = useState<BookingResult | null>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);
  const firstChipRef = useRef<HTMLDivElement>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<BookingValues, unknown, BookingPayload>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      relationship: compact ? 'self' : undefined,
      service_ids: preselectedServiceIds,
      area: '',
      preferred_start: '',
      note: '',
      consent: undefined,
      website: '',
    },
  });
  const noteLength = (watch('note') ?? '').length;

  // `register` also returns `required`, `min` and so on, which clash with Field's own typed
  // `required` + `requiredLabel`. Field needs only these four.
  const bind = (name: keyof BookingValues) => {
    const { onChange, onBlur, ref, name: fieldName } = register(name);
    return { onChange, onBlur, ref, name: fieldName };
  };

  useEffect(() => {
    if (phase === 'sent') thanksRef.current?.focus();
  }, [phase]);

  const security = useTurnstile();

  const onValid = async (values: BookingPayload) => {
    const payload: BookingPayload = simple ? { ...values, general: true } : values;
    if (security.blocked) return;
    setPhase('sending');
    try {
      const done = await (security.token ? submit(payload, undefined, security.token) : submit(payload));
      setResult(done);
      setPhase('sent');
      if (openWhatsappAfter) window.open(done.whatsappUrl, '_blank', 'noopener');
    } catch (error) {
      if (error instanceof BookingError && error.kind === 'rate_limited') {
        setPhase('rate_limited');
      } else if (error instanceof BookingError && error.kind === 'validation') {
        for (const [field, message] of Object.entries(error.fields)) {
          if (field in payload) setError(field as keyof BookingValues, { message });
        }
        setPhase('editing');
      } else {
        setPhase('failed'); // the form stays mounted, so nothing the visitor typed is lost
      }
      security.reset();
    }
  };

  // Field refs make react-hook-form focus the first invalid control. Chips are not
  // registered, so when the care list is the problem we focus it ourselves.
  const onInvalid = (invalid: FieldErrors<BookingValues>) => {
    if (invalid.service_ids && Object.keys(invalid).length === 1) {
      firstChipRef.current?.querySelector('button')?.focus();
    }
  };

  if (phase === 'sent' && result) {
    return (
      <section className={styles.card} data-state="success" aria-labelledby="booking-thanks">
        <h2 id="booking-thanks" ref={thanksRef} tabIndex={-1} className={styles.title}>
          {copy.thanksHeading}
        </h2>
        <ButtonGroup flush><Button
          variant="whatsapp"
          href={result.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onContactClick?.('whatsapp')}
        >
          {copy.continueOnWhatsapp}
        </Button></ButtonGroup>
        <p className={styles.reference}>{copy.referenceLine(result.reference)}</p>
      </section>
    );
  }

  const busy = phase === 'sending';
  const failed = phase === 'failed' || phase === 'rate_limited';

  return (
    <form className={styles.card} onSubmit={handleSubmit(onValid, onInvalid)} noValidate>
      <h2 className={styles.title}>{copy.title}</h2>
      <ButtonGroup flush><Button
        variant="whatsapp"
        href={plainWhatsappUrl(whatsappDigits)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onContactClick?.('whatsapp')}
      >
        {copy.chatOnWhatsapp}
      </Button></ButtonGroup>
      <p className={styles.or}>{copy.or}</p>

      <Field
        label={copy.name}
        required
        requiredLabel={copy.required}
        autoComplete="name"
        error={errors.name?.message}
        {...bind('name')}
      />
      <Field
        label={copy.phone}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        requiredLabel={copy.required}
        error={errors.phone?.message}
        {...bind('phone')}
      />
      {!compact && !simple && <Field
        label={copy.email}
        type="email"
        inputMode="email"
        autoComplete="email"
        error={errors.email?.message}
        {...bind('email')}
      />}
      {!simple && <Field
        kind="select"
        label={copy.relationship}
        required
        requiredLabel={copy.required}
        error={errors.relationship?.message}
        defaultValue=""
        {...bind('relationship')}
      >
        <option value="" disabled>
          {copy.preferredStartPlaceholder}
        </option>
        {RELATIONSHIPS.filter((key) => !whoOptions?.length || whoOptions.includes(key)).map((key) => (
          <option key={key} value={key}>
            {copy.relationshipOptions[key]}
          </option>
        ))}
      </Field>}

      {!compact && !simple && <BookingServiceSelector
        control={control}
        errors={errors}
        services={services}
        copy={copy}
        firstChipRef={firstChipRef}
      />}

      {compact && preselectedServiceIds.length > 0 ? (
        <p className={styles.service}>
          {copy.forService(
            services.filter((item) => preselectedServiceIds.includes(item.id)).map((item) => item.name).join(', '),
          )}
        </p>
      ) : null}
      {!simple && (
        <Controller
          control={control}
          name="area"
          render={({ field }) => (
            <ChoiceField
              label={copy.area}
              options={areaSuggestions}
              placeholder={copy.areaPlaceholder}
              otherLabel={copy.otherArea}
              otherInputLabel={copy.areaOther}
              autoComplete="address-level2"
              required
              requiredLabel={copy.required}
              error={errors.area?.message}
              value={field.value ?? ''}
              onChange={field.onChange}
              maxLength={80}
            />
          )}
        />
      )}

      {!compact && !simple && <Field kind="select" label={copy.preferredStart} {...bind('preferred_start')}>
        <option value="">{copy.preferredStartPlaceholder}</option>
        {START_OPTIONS.filter((key) => !startOptions?.length || startOptions.includes(key)).map((key) => (
          <option key={key} value={key}>
            {copy.preferredStartOptions[key]}
          </option>
        ))}
      </Field>}

      {simple ? (
        <>
          <p className={styles.medicalDetailsWarning} role="note">
            {copy.medicalDetailsWarning}
          </p>
          <Field
            kind="textarea"
            label={copy.addMessage}
            maxLength={NOTE_MAX + 50}
            error={errors.note?.message}
            {...bind('note')}
          />
        </>
      ) : null}
      {!compact && !simple && <>
      <p className={styles.medicalDetailsWarning} role="note">
        {copy.medicalDetailsWarning}
      </p>
      <Field
        kind="textarea"
        label={copy.note}
        maxLength={NOTE_MAX + 50}
        aria-describedby="note-hint"
        error={errors.note?.message}
        {...bind('note')}
      />
      <p id="note-hint" className={styles.hint}>
        {copy.noteHint} {copy.noteCount(noteLength, NOTE_MAX)}
      </p>
      </>}

      <Checkbox
        className={styles.consent}
        aria-required="true"
        label={
          <>
            {copy.consent} <Link to="/privacy">{copy.privacyLink}</Link>
          </>
        }
        {...register('consent')}
      />
      {errors.consent ? (
        <p className={styles.error} role="alert">
          {errors.consent.message}
        </p>
      ) : null}

      {/* Honeypot: off screen, skipped by keyboards and screen readers. Humans never fill it. */}
      <div className={styles.trap} aria-hidden="true">
        <label>
          {copy.honeypotLabel}
          <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
        </label>
      </div>

      {failed ? (
        <div className={styles.failure} role="alert">
          <p>{phase === 'rate_limited' ? copy.rateLimited : copy.sendFailed}</p>
          <div className={styles.fallbacks}>
            <Button href={callHref} onClick={() => onContactClick?.('call')}>
              {copy.callNow}
            </Button>
            <Button
              variant="whatsapp"
              href={plainWhatsappUrl(whatsappDigits)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onContactClick?.('whatsapp')}
            >
              {copy.chatOnWhatsapp}
            </Button>
          </div>
        </div>
      ) : null}

      {security.widget}
      <Button type="submit" disabled={busy || security.blocked} aria-busy={busy}>
        {busy ? copy.sending : copy.send}
      </Button>
    </form>
  );
}
