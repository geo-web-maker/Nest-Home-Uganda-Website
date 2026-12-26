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
  /** Tour keys that are closed to this person. */
  closed?: readonly string[];
  onFinish: (result: 'complete' | 'stopped') => void;
  /** Called when the user gets past the last step of one tour. */
  onSection?: (section: DemoSection) => void;
};

type CardPosition = 'top' | 'bottom' | 'middle';

const HIGHLIGHT = 'nest-guide-highlight';
/** How long a review step's card stays open before it shrinks out of the way. */
const COLLAPSE_AFTER_MS = 8000;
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

/** The ring's box: the target plus a margin, stopped at any fixed header or bottom bar over it. */
function ringBox(target: HTMLElement): { top: number; left: number; width: number; height: number } | null {
  const rect = target.getBoundingClientRect();
  let top = rect.top - 7;
  let bottom = rect.bottom + 7;
  const left = rect.left - 7;
  const right = rect.right + 7;
  const bars = target.closest('[role="dialog"]') ? [] : document.querySelectorAll<HTMLElement>('header, nav, [class*="bottom"], [class*="topbar"]');
  for (const node of bars) {
    if (node.contains(target) || target.contains(node) || node.closest('.nest-guide-tour')) continue;
    if (!['fixed', 'sticky'].includes(window.getComputedStyle(node).position)) continue;
    const bar = node.getBoundingClientRect();
    // Skip hidden bars, tall sidebars and anything beside the ring.
    if (!bar.height || bar.height > window.innerHeight / 2 || right <= bar.left || left >= bar.right) continue;
    if (bar.top + bar.height / 2 < window.innerHeight / 2) top = Math.max(top, bar.bottom);
    else bottom = Math.min(bottom, bar.top);
  }
  return bottom > top ? { top, left: rect.left - 7, width: rect.width + 14, height: bottom - top } : null;
}

export function GuideTourRunner({ tours, initialTour, scopes, isSuperadmin = false, closed, onFinish, onSection }: Props) {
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
  // Set when the last action of a section has been done, so the person sees it worked.
  const [wellDone, setWellDone] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const previousTarget = useRef<HTMLElement | null>(null);
  const finished = useRef(false);
  const actionNavigation = useRef(false);
  const skippedSteps = useRef(new Set<string>());
  const missingSteps = useRef(new Set<string>());

  const availableTours = useMemo(() => tours
    .filter((tour) => !closed?.includes(tour.key))
    .filter((tour) => isSuperadmin || hasGuideScopes(scopes, tour.scopes ?? []))
    .map((tour) => ({ ...tour, steps: tour.steps.filter((step) => permitted(step, scopes, isSuperadmin)) }))
    .filter((tour) => tour.steps.length > 0), [tours, scopes, isSuperadmin, closed]);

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
    // Stay on the page the last action opened.
    if (!currentTour || wellDone) return;
    const expectedPath = currentStep?.path ?? currentTour.path;
    if (currentStep?.advance?.event === 'click' && actionNavigation.current) return;
    if (location.pathname === expectedPath) return;
    navigate(expectedPath, { replace: true });
  }, [currentTour, currentStep, location.pathname, navigate, wellDone]);

  useEffect(() => {
    if (!currentTour || !currentStep || wellDone) return;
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
      // Leave the page where it is when the target is already in the upper part of the screen.
      const before = found.getBoundingClientRect();
      if (before.top < 80 || before.bottom > window.innerHeight * 0.45) found.scrollIntoView?.({ block: 'start', behavior: 'auto' });
      const bounds = found.getBoundingClientRect();
      // No space is added to the page, so the card takes the side of the target with more room.
      setPosition(bounds.top > window.innerHeight - bounds.bottom ? 'top' : 'bottom');
    };
    previousTarget.current?.classList.remove(HIGHLIGHT);
    previousTarget.current = null;
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-guide'] });
    startTimer();
    sync();
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [currentTour, currentStep, location.pathname, wellDone]);

  useEffect(() => () => previousTarget.current?.classList.remove('nest-guide-highlight'), []);

  const moveOn = useCallback(() => {
    setWellDone(false);
    if (tourIndex < queue.length - 1) {
      setTourIndex((value) => value + 1);
      setStepIndex(0);
      return;
    }
    finish('complete');
  }, [tourIndex, queue.length, finish]);

  const goNext = useCallback((byAction = false) => {
    if (!currentTour || wellDone) return;
    if (byAction) skippedSteps.current.delete(`${currentTour.key}#${stepIndex}`);
    if (stepIndex < currentTour.steps.length - 1) {
      setStepIndex((value) => value + 1);
      return;
    }
    const count = (steps: Set<string>) => [...steps].filter((id) => id.startsWith(`${currentTour.key}#`)).length;
    onSection?.({ key: currentTour.key, version: currentTour.version, skipped: count(skippedSteps.current), missing: count(missingSteps.current) });
    if (byAction) {
      previousTarget.current?.classList.remove(HIGHLIGHT);
      setTarget(null);
      setWellDone(true);
      return;
    }
    moveOn();
  }, [currentTour, stepIndex, wellDone, moveOn, onSection]);

  useEffect(() => {
    if (missingAnchor && currentTour) missingSteps.current.add(`${currentTour.key}#${stepIndex}`);
  }, [missingAnchor, currentTour, stepIndex]);

  useEffect(() => {
    if (!currentStep?.advance || wellDone) return;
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
          goNext(true);
        }, 0);
      }
    };
    node.addEventListener(eventName, advance, true);
    return () => node.removeEventListener(eventName, advance, true);
  }, [currentStep, target, goNext, wellDone]);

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

  // Keep keyboard focus on the bubble when the card shrinks.
  useEffect(() => {
    if (collapsed) cardRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [collapsed]);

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
      const next = ringBox(target);
      setRing((old) => (old && next && old.top === next.top && old.left === next.left && old.width === next.width && old.height === next.height
        ? old : next));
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
  if (wellDone) {
    // A guide for the page the last action opened, if there is one.
    const here = availableTours.find((tour) => tour.key !== currentTour.key
      && (location.pathname === tour.path || (tour.path !== '/' && location.pathname.startsWith(`${tour.path}/`))));
    const inFullTour = tourIndex < queue.length - 1;
    const openHere = () => {
      if (!here) return;
      setQueue([here]);
      setTourIndex(0);
      setStepIndex(0);
      setWellDone(false);
    };
    return <div className="nest-guide-tour" aria-live="polite">
      <section className="nest-guide-tour__card nest-guide-tour__card--bottom" role="dialog" aria-modal="false" aria-labelledby="nest-guide-tour-title">
        <h2 id="nest-guide-tour-title">{copy.wellDone}</h2>
        <p>{here && !inFullTour ? copy.wellDoneGuide : copy.wellDoneBody}</p>
        <div className="nest-guide-tour__controls">
          {inFullTour ? <>
            <button type="button" className="nest-guide-tour__quiet" onClick={() => finish('stopped')}>{copy.exit}</button>
            <button type="button" className="nest-guide-tour__primary" autoFocus onClick={moveOn}>{copy.nextSection}</button>
          </> : here ? <>
            <button type="button" className="nest-guide-tour__quiet" onClick={moveOn}>{copy.exit}</button>
            <button type="button" className="nest-guide-tour__primary" autoFocus onClick={openHere}>{copy.openGuide}</button>
          </> : <button type="button" className="nest-guide-tour__primary" autoFocus onClick={moveOn}>{copy.exit}</button>}
        </div>
      </section>
    </div>;
  }
  const stepNumber = stepIndex + 1;
  const totalSteps = currentTour.steps.length;
  const overallNumber = queue.slice(0, tourIndex).reduce((total, tour) => total + tour.steps.length, 0) + stepNumber;
  const overallTotal = queue.reduce((total, tour) => total + tour.steps.length, 0);
  const title = currentStep.title;
  const body = missingAnchor
    ? `${currentStep.body} This item is not on this screen. You can continue.`
    : currentStep.body;

  return <div className="nest-guide-tour" aria-live="polite">
    {ring && <div className={`nest-guide-tour__ring${currentStep.advance ? ' nest-guide-tour__ring--dim' : ''}`} style={ring} aria-hidden="true" />}
    <section
      ref={cardRef}
      className={`nest-guide-tour__card nest-guide-tour__card--${position}${collapsed ? ' nest-guide-tour__card--collapsed' : ''}`}
      onPointerDown={collapsed ? undefined : () => setKeepOpen(true)}
      role="dialog"
      aria-modal="false"
      aria-labelledby="nest-guide-tour-title"
      aria-describedby="nest-guide-tour-body"
    >
      {collapsed ? (
        <button type="button" className="nest-guide-tour__bubble" aria-expanded={false} onClick={() => { setKeepOpen(true); setCollapsed(false); }}>
          <span id="nest-guide-tour-title" className="nest-guide-tour__sr">{title}</span>
          {copy.step} {overallNumber} {copy.of} {overallTotal}
        </button>
      ) : <>
      <div className="nest-guide-tour__meta">
        <span>{overallNumber} {copy.of} {overallTotal}</span>
        <button type="button" className="nest-guide-tour__close nest-guide-tour__toggle" onClick={() => setCollapsed(true)}>{copy.hide}</button>
        <button type="button" className="nest-guide-tour__close" aria-label={copy.close} onClick={() => finish('stopped')}>{copy.close}</button>
      </div>
      <h2 id="nest-guide-tour-title">{title}</h2>
      <p id="nest-guide-tour-body">{body}</p>
      {!currentStep.advance && !missingAnchor && !keepOpen && <p className="nest-guide-tour__hint">{copy.bubbleHint}</p>}
      <div className="nest-guide-tour__controls">
        <button type="button" className="nest-guide-tour__quiet" onClick={back} disabled={tourIndex === 0 && stepIndex === 0}>{copy.back}</button>
        <button type="button" className="nest-guide-tour__quiet" onClick={skip}>{copy.skip}</button>
        <button type="button" className="nest-guide-tour__primary" onClick={next} disabled={!canAdvance}>
          {stepIndex === totalSteps - 1 && tourIndex === queue.length - 1 ? copy.done : copy.next}
        </button>
      </div>
      <div className="nest-guide-tour__footer">
        <span>{currentStep.advance && !canAdvance ? copy.tryAction : null}</span>
        <button type="button" className="nest-guide-tour__stop" onClick={() => finish('stopped')}>{copy.stop}</button>
      </div>
      </>}
    </section>
    {missingAnchor && <span className="nest-guide-tour__missing" role="status">{copy.missing}</span>}
  </div>;
}
