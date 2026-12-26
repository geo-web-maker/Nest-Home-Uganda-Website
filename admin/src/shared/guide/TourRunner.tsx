/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { GuideAdvanceEvent, GuideTourDefinition, GuideTourStep } from './tourTypes';
import { GUIDE_TOUR_COPY as copy } from './copy';
import './tour-runner.css';
import type { DemoSection } from './sections';

type Props = {
  tours: readonly GuideTourDefinition[];
  initialTour: string;
  scopes: readonly string[];
  isSuperadmin?: boolean;
  onFinish: (result: 'complete' | 'stopped') => void;
  /** Called when the user gets past the last step of one tour. */
  onSection?: (section: DemoSection) => void;
};

type CardPosition = 'top' | 'bottom' | 'middle';

const HIGHLIGHT = 'nest-guide-highlight';
/** How long a review step's card stays open before it shrinks out of the way. */
const COLLAPSE_AFTER_MS = 6000;
export const ANCHOR_WAIT_MS = 4000;
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function hasGuideScopes(available: readonly string[], required: readonly string[]): boolean {
  return required.every((scope) => available.includes(scope));
}

function permitted(step: GuideTourStep, scopes: readonly string[], isSuperadmin: boolean): boolean {
  return isSuperadmin || hasGuideScopes(scopes, step.scopes ?? []);
}

function findAnchor(anchor?: string): HTMLElement | null {
  if (!anchor) return null;
  return document.querySelector<HTMLElement>(`[data-guide="${anchor.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);
}

export function GuideTourRunner({ tours, initialTour, scopes, isSuperadmin = false, onFinish, onSection }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const [queue, setQueue] = useState<GuideTourDefinition[]>([]);
  const [tourIndex, setTourIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [missingAnchor, setMissingAnchor] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [position, setPosition] = useState<CardPosition>('bottom');
  const [collapsed, setCollapsed] = useState(false);
  const [keepOpen, setKeepOpen] = useState(false);
  const [ring, setRing] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const previousTarget = useRef<HTMLElement | null>(null);
  const finished = useRef(false);
  const actionNavigation = useRef(false);
  const skippedSteps = useRef(new Set<string>());
  const missingSteps = useRef(new Set<string>());

  const availableTours = useMemo(() => tours
    .filter((tour) => isSuperadmin || hasGuideScopes(scopes, tour.scopes ?? []))
    .map((tour) => ({ ...tour, steps: tour.steps.filter((step) => permitted(step, scopes, isSuperadmin)) }))
    .filter((tour) => tour.steps.length > 0), [tours, scopes, isSuperadmin]);

  const currentTour = queue[tourIndex];
  const currentStep = currentTour?.steps[stepIndex];
  const canAdvance = !currentStep?.advance || advanced || missingAnchor;

  const finish = useCallback((result: 'complete' | 'stopped' = 'stopped') => {
    if (finished.current) return;
    finished.current = true;
    previousTarget.current?.classList.remove('nest-guide-highlight');
    if (previousTarget.current?.isConnected) previousTarget.current.focus({ preventScroll: true });
    previousTarget.current = null;
    onFinish(result);
  }, [onFinish]);

  useEffect(() => {
    const selected = initialTour === 'all'
      ? availableTours
      : availableTours.filter((tour) => tour.key === initialTour || tour.path === initialTour);
    if (!selected.length) {
      finish('stopped');
      return;
    }
    finished.current = false;
    setQueue(selected);
    setTourIndex(0);
    setStepIndex(0);
  }, [availableTours, initialTour, finish]);

  useEffect(() => {
    if (!currentTour) return;
    const expectedPath = currentStep?.path ?? currentTour.path;
    if (currentStep?.advance?.event === 'click' && actionNavigation.current) return;
    if (location.pathname === expectedPath) return;
    navigate(expectedPath, { replace: true });
  }, [currentTour, currentStep, location.pathname, navigate]);

  useEffect(() => {
    if (!currentTour || !currentStep) return;
    if (currentStep.advance?.event === 'click' && actionNavigation.current) return;
    setAdvanced(false);
    setTarget(null);
    setMissingAnchor(false);
    setPosition('middle');
    let current: HTMLElement | null = null;
    let timer: number | undefined;
    const startTimer = () => {
      window.clearTimeout(timer);
      if (!currentStep.anchor) return;
      timer = window.setTimeout(() => { if (!current) setMissingAnchor(true); }, ANCHOR_WAIT_MS);
    };
    const highlight = (element: HTMLElement) => {
      // Only write when needed: classList.add records a mutation even if the class is present.
      if (!element.classList.contains(HIGHLIGHT)) element.classList.add(HIGHLIGHT);
    };
    const sync = () => {
      const found = findAnchor(currentStep.anchor);
      if (found === current) {
        if (found) highlight(found);
        return;
      }
      current?.classList.remove(HIGHLIGHT);
      current = found;
      previousTarget.current = found;
      setTarget(found);
      if (!found) {
        setPosition('middle');
        startTimer();
        return;
      }
      window.clearTimeout(timer);
      setMissingAnchor(false);
      highlight(found);
      found.scrollIntoView?.({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const bounds = found.getBoundingClientRect();
      setPosition(bounds.top > window.innerHeight / 2 ? 'top' : 'bottom');
    };
    previousTarget.current?.classList.remove(HIGHLIGHT);
    previousTarget.current = null;
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-guide'] });
    startTimer();
    sync();
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [currentTour, currentStep, location.pathname]);

  useEffect(() => () => previousTarget.current?.classList.remove('nest-guide-highlight'), []);

  const goNext = useCallback(() => {
    if (!currentTour) return;
    if (stepIndex < currentTour.steps.length - 1) {
      setStepIndex((value) => value + 1);
      return;
    }
    const count = (steps: Set<string>) => [...steps].filter((id) => id.startsWith(`${currentTour.key}#`)).length;
    onSection?.({ key: currentTour.key, version: currentTour.version, skipped: count(skippedSteps.current), missing: count(missingSteps.current) });
    if (tourIndex < queue.length - 1) {
      setTourIndex((value) => value + 1);
      setStepIndex(0);
      return;
    }
    finish('complete');
  }, [currentTour, stepIndex, tourIndex, queue.length, finish, onSection]);

  useEffect(() => {
    if (missingAnchor && currentTour) missingSteps.current.add(`${currentTour.key}#${stepIndex}`);
  }, [missingAnchor, currentTour, stepIndex]);

  useEffect(() => {
    if (!currentStep?.advance) return;
    // Wait for the target. A click elsewhere (including this card) must not count.
    if (currentStep.anchor && !target) return;
    const node: HTMLElement | Document = target ?? document;
    const eventName: GuideAdvanceEvent = currentStep.advance.event;
    const advance = (event: Event) => {
      if (eventName === 'input') {
        // Typing only unlocks Next, so the user can finish the word.
        const value = (event.target as HTMLInputElement | null)?.value ?? '';
        setAdvanced(value.trim().length > 0);
        return;
      }
      setAdvanced(true);
      if (eventName === 'click') actionNavigation.current = true;
      if (eventName === 'click' || eventName === 'change') {
        window.setTimeout(() => {
          actionNavigation.current = false;
          setAdvanced(false);
          goNext();
        }, 0);
      }
    };
    node.addEventListener(eventName, advance, true);
    return () => node.removeEventListener(eventName, advance, true);
  }, [currentStep, target, goNext]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const focusable = card.querySelector<HTMLElement>('button:not([disabled])');
    focusable?.focus({ preventScroll: true });
  }, [currentTour, currentStep]);

  // Every step starts with the full card.
  useEffect(() => {
    setCollapsed(false);
    setKeepOpen(false);
  }, [currentTour, currentStep]);

  // Review steps only: an action step keeps its instruction on screen.
  useEffect(() => {
    if (!currentStep || currentStep.advance || missingAnchor || collapsed || keepOpen) return undefined;
    const timer = window.setTimeout(() => setCollapsed(true), COLLAPSE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [currentStep, missingAnchor, collapsed, keepOpen]);

  // The ring is drawn in the tour layer, so the target keeps its own stacking order.
  useEffect(() => {
    if (!target) { setRing(null); return undefined; }
    const place = () => {
      const { top, left, width, height } = target.getBoundingClientRect();
      setRing((old) => (old && old.top === top && old.left === left && old.width === width && old.height === height
        ? old : { top, left, width, height }));
    };
    place();
    const timer = window.setInterval(place, 200);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [target]);

  const next = () => {
    if (canAdvance) goNext();
  };

  const back = () => {
    actionNavigation.current = false;
    setAdvanced(false);
    if (stepIndex > 0) {
      setStepIndex((value) => value - 1);
      return;
    }
    if (tourIndex > 0) {
      const previous = queue[tourIndex - 1];
      setTourIndex((value) => value - 1);
      setStepIndex(Math.max(0, (previous?.steps.length ?? 1) - 1));
    }
  };

  /** Move on without doing the action. Stop tour is the way to leave. */
  const skip = () => {
    actionNavigation.current = false;
    setAdvanced(false);
    if (currentStep?.advance && currentTour) skippedSteps.current.add(`${currentTour.key}#${stepIndex}`);
    goNext();
  };

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const inTarget = target
        ? [...(target.matches(FOCUSABLE) ? [target] : []), ...target.querySelectorAll<HTMLElement>(FOCUSABLE)]
        : [];
      const nodes = [...inTarget, ...card.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!nodes.length) return;
      event.preventDefault();
      const at = nodes.indexOf(document.activeElement as HTMLElement);
      const direction = event.shiftKey ? -1 : 1;
      const to = at === -1 ? 0 : (at + direction + nodes.length) % nodes.length;
      nodes[to]?.focus();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [currentTour, currentStep, target]);

  if (!currentTour || !currentStep) return null;
  const stepNumber = stepIndex + 1;
  const totalSteps = currentTour.steps.length;
  const overallNumber = queue.slice(0, tourIndex).reduce((total, tour) => total + tour.steps.length, 0) + stepNumber;
  const overallTotal = queue.reduce((total, tour) => total + tour.steps.length, 0);
  const title = currentStep.title;
  const body = missingAnchor
    ? `${currentStep.body} This target is not on the current screen. You can continue.`
    : currentStep.body;

  return <div className="nest-guide-tour" aria-live="polite">
    {ring && <div className={`nest-guide-tour__ring${currentStep.advance ? ' nest-guide-tour__ring--dim' : ''}`} style={ring} aria-hidden="true" />}
    <section
      ref={cardRef}
      className={`nest-guide-tour__card nest-guide-tour__card--${position}${collapsed ? ' nest-guide-tour__card--collapsed' : ''}`}
      onPointerDown={() => setKeepOpen(true)}
      role="dialog"
      aria-modal="false"
      aria-labelledby="nest-guide-tour-title"
      aria-describedby="nest-guide-tour-body"
    >
      <div className="nest-guide-tour__meta">
        <span>{overallNumber} {copy.of} {overallTotal}</span>
        {queue.length > 1 && <span>{currentTour.key}</span>}
        <button type="button" className="nest-guide-tour__close nest-guide-tour__toggle" aria-expanded={!collapsed} onClick={() => { setKeepOpen(true); setCollapsed((value) => !value); }}>{collapsed ? copy.show : copy.hide}</button>
        <button type="button" className="nest-guide-tour__close" aria-label={copy.close} onClick={() => finish('stopped')}>{copy.close}</button>
      </div>
      <h2 id="nest-guide-tour-title">{title}</h2>
      <p id="nest-guide-tour-body">{body}</p>
      <div className="nest-guide-tour__controls">
        <button type="button" className="nest-guide-tour__quiet" onClick={back} disabled={tourIndex === 0 && stepIndex === 0}>{copy.back}</button>
        <button type="button" className="nest-guide-tour__quiet" onClick={skip}>{copy.skip}</button>
        <button type="button" className="nest-guide-tour__primary" onClick={next} disabled={!canAdvance}>
          {stepIndex === totalSteps - 1 && tourIndex === queue.length - 1 ? copy.done : copy.next}
        </button>
      </div>
      <div className="nest-guide-tour__footer">
        <span>{currentStep.advance && !canAdvance ? copy.tryAction : `Tour: ${currentTour.key}`}</span>
        <button type="button" className="nest-guide-tour__stop" onClick={() => finish('stopped')}>{copy.stop}</button>
      </div>
    </section>
    {missingAnchor && <span className="nest-guide-tour__missing" role="status">{copy.missing}</span>}
  </div>;
}
