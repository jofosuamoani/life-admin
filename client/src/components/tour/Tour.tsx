import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../../api/auth';
import { useAuth, useCurrentUser } from '../../lib/auth';
import { useTasks } from '../tasks/TasksProvider';
import TaskExample from './TaskExample';
import { TOUR_PAGES, TOUR_STEPS } from './steps';

interface TourContextValue {
  /** Goes to the dashboard and starts the tour from the beginning. */
  start: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used inside <TourProvider>');
  return ctx;
}

/** Below this width the sidebar is a drawer (matches global.css). */
const DRAWER_QUERY = '(max-width: 900px)';

/**
 * The welcome tour: starts by itself on the dashboard for an account that
 * hasn't seen it, and again whenever `start()` is called (Settings). It moves
 * between the dashboard and the Tasks page as it goes. Finishing, skipping or
 * leaving those pages counts as done, recorded on the server so it doesn't
 * start again on another device.
 */
export function TourProvider({
  setNavOpen,
  children,
}: {
  /** Opens or closes the phone menu drawer, for the sidebar steps. */
  setNavOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const user = useCurrentUser();
  const { updateUser } = useAuth();
  const { status, tasks, openCreate } = useTasks();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const onTourPage = (TOUR_PAGES as readonly string[]).includes(pathname);

  // New accounts: start on the dashboard once tasks have loaded, so what it points at is there.
  useEffect(() => {
    if (!user.tourDone && !active && pathname === '/' && status === 'ready') setActive(true);
  }, [user.tourDone, active, pathname, status]);

  const running = active && onTourPage && status === 'ready';

  const finish = useCallback(() => {
    setActive(false);
    setStep(0);
    setNavOpen(false);
    if (!user.tourDone) {
      updateUser({ ...user, tourDone: true });
      // If this fails, the tour just shows again next time.
      authApi.markTourDone().catch(() => {});
    }
  }, [user, updateUser, setNavOpen]);

  const goTo = useCallback(
    (index: number) => {
      setStep(index);
      const page = TOUR_STEPS[index].page;
      if (page !== pathname) navigate(page);
    },
    [pathname, navigate],
  );

  const start = useCallback(() => {
    setActive(true);
    goTo(0);
  }, [goTo]);

  // Leaving the tour's pages mid-tour (e.g. the browser's Back button) ends it.
  // Only once it has shown: starting from Settings is on another page until
  // the router catches up with the navigation.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && active && !onTourPage) finish();
    wasRunning.current = running;
  }, [running, active, onTourPage, finish]);

  // On phones the sidebar is a drawer: open it for the steps that point into it.
  // (Runs after Layout closes the drawer on navigation, which is a layout effect.)
  useEffect(() => {
    if (running && window.matchMedia(DRAWER_QUERY).matches) setNavOpen(!!TOUR_STEPS[step].inSidebar);
  }, [running, step, pathname, setNavOpen]);

  const value = useMemo(() => ({ start }), [start]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {running && (
        <TourOverlay
          index={step}
          onBack={() => goTo(Math.max(0, step - 1))}
          onNext={() => (step < TOUR_STEPS.length - 1 ? goTo(step + 1) : finish())}
          onSkip={finish}
          onAddTask={
            tasks.length === 0
              ? () => {
                  finish();
                  openCreate();
                }
              : undefined
          }
        />
      )}
    </TourContext.Provider>
  );
}

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Space between the highlighted element and the spotlight's edge. */
const SPOT_PADDING = 6;
const GAP = 12;
const MARGIN = 12;

/**
 * Where the step's card goes: to the right of a target on the left of the
 * screen (the desktop sidebar), otherwise below it, otherwise above it,
 * otherwise at the bottom of the screen. Centred when there's no target.
 * Always kept on screen.
 */
export function placeCard(
  target: Box | null,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
): { top: number; left: number } {
  const clampX = (x: number) => Math.max(MARGIN, Math.min(x, viewport.width - card.width - MARGIN));
  const clampY = (y: number) => Math.max(MARGIN, Math.min(y, viewport.height - card.height - MARGIN));
  if (!target) {
    return { top: clampY((viewport.height - card.height) / 2), left: clampX((viewport.width - card.width) / 2) };
  }
  const right = target.left + target.width + SPOT_PADDING + GAP;
  if (target.left < viewport.width / 3 && right + card.width + MARGIN <= viewport.width) {
    return { top: clampY(target.top + target.height / 2 - card.height / 2), left: right };
  }
  const centredX = clampX(target.left + target.width / 2 - card.width / 2);
  const below = target.top + target.height + SPOT_PADDING + GAP;
  if (below + card.height + MARGIN <= viewport.height) return { top: below, left: centredX };
  const above = target.top - SPOT_PADDING - GAP - card.height;
  if (above >= MARGIN) return { top: above, left: centredX };
  return { top: viewport.height - card.height - MARGIN, left: centredX };
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

function TourOverlay({
  index,
  onBack,
  onNext,
  onSkip,
  onAddTask,
}: {
  index: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  onAddTask?: () => void;
}) {
  const step = TOUR_STEPS[index];
  const first = index === 0;
  const last = index === TOUR_STEPS.length - 1;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const [layout, setLayout] = useState<{ target: Box | null; width: number; height: number }>({
    target: null,
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);

  // A modal dialog: in the top layer (above the phone drawer), focus stays in
  // it, and the page behind can't be clicked. Opened before the card is
  // measured below: a closed dialog has no size.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  // Follow the target as it moves (drawer sliding in, scrolling, resizing).
  // Measured every frame, but only re-rendered when something changed.
  useEffect(() => {
    const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null;
    el?.scrollIntoView?.({ block: 'nearest' });
    let frame = 0;
    const measure = () => {
      const r = el?.getBoundingClientRect();
      const target = r && r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = window.innerHeight;
      setLayout((prev) =>
        sameBox(prev.target, target) && prev.width === width && prev.height === height ? prev : { target, width, height },
      );
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  }, [step.target]);

  // Place the card once its size is known.
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card || !dialogRef.current?.open) return;
    setCardPos(placeCard(layout.target, { width: card.offsetWidth, height: card.offsetHeight }, layout));
  }, [layout, index]);

  // Focus the main button on each step (once the card is visible: hidden elements can't take focus).
  const placed = cardPos !== null;
  useEffect(() => {
    if (placed) primaryRef.current?.focus();
  }, [index, placed]);

  const { target } = layout;
  return (
    <dialog
      ref={dialogRef}
      className="tour"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(e) => {
        e.preventDefault(); // Esc: skip, through React state
        onSkip();
      }}
    >
      {target ? (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: target.top - SPOT_PADDING,
            left: target.left - SPOT_PADDING,
            width: target.width + SPOT_PADDING * 2,
            height: target.height + SPOT_PADDING * 2,
          }}
        />
      ) : (
        <div className="tour-dim" aria-hidden="true" />
      )}
      <div
        ref={cardRef}
        className={`tour-card${step.example ? ' tour-card-wide' : ''}`}
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : { visibility: 'hidden' }}
      >
        <div aria-live="polite">
          <p className="tour-progress">
            {index + 1} of {TOUR_STEPS.length}
          </p>
          <h2 id={titleId}>{step.title}</h2>
          <p id={bodyId} className="tour-body">
            {step.body}
          </p>
        </div>
        {step.example && <TaskExample variant={step.example} />}
        <div className="tour-actions">
          {!last && (
            <button type="button" className="link-button tour-skip" onClick={onSkip}>
              Skip tour
            </button>
          )}
          {!first && !last && (
            <button type="button" className="button secondary" onClick={onBack}>
              Back
            </button>
          )}
          {last && onAddTask && (
            <button type="button" className="button secondary" onClick={onAddTask}>
              Add my first task
            </button>
          )}
          <button ref={primaryRef} type="button" className="button primary" onClick={onNext}>
            {first ? 'Show me around' : last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
