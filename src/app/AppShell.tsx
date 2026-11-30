import { useEffect, useId, useRef } from 'react';
import { appName, intro, navigation, steps } from '../content/copy';
import { sound } from '../lib/sound';
import { useSoundOn } from '../lib/useSound';
import { Button, StepIndicator } from '../ui';
import { nextBlocker, STEP_IDS, stepIndex } from './journey';
import { useJourney } from './JourneyProvider';
import { StepScreen } from './StepScreen';
import { useJourneySounds } from './useJourneySounds';
import styles from './AppShell.module.css';

/**
 * The frame around every screen: the step indicator and Restart at the top, Back and Next
 * at the bottom. Earlier steps are always one click away, so the player never gets stuck.
 */
export function AppShell() {
  const { state, dispatch } = useJourney();
  const current = stepIndex(state.step);
  const isFirst = current === 0;
  const isLast = current === STEP_IDS.length - 1;
  const blocker = nextBlocker(state);
  const reasonId = useId();
  const soundOn = useSoundOn();
  useJourneySounds(state);

  // The browser tab names the step, so history and screen readers say where the player is.
  useEffect(() => {
    document.title = isFirst ? intro.title : navigation.pageTitle(steps[current].label);
  }, [current, isFirst]);

  // On a new step, move focus to the new screen's heading, so a screen reader announces
  // it and Tab continues from the top of the screen. The main area is the fallback.
  const main = useRef<HTMLElement>(null);
  const shownStep = useRef(state.step);
  useEffect(() => {
    if (shownStep.current === state.step) return;
    shownStep.current = state.step;
    const heading = main.current?.querySelector<HTMLElement>('h1[tabindex]');
    (heading ?? main.current)?.focus();
  }, [state.step]);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.bar}>
          <p className={styles.brand}>{appName}</p>
          <div className={styles.steps}>
            <StepIndicator
              steps={steps}
              current={current}
              onSelect={(i) => dispatch({ type: 'goTo', step: STEP_IDS[i] })}
            />
          </div>
          <div className={styles.tools}>
            <Button
              variant="ghost"
              size="sm"
              icon={soundOn ? 'sound' : 'mute'}
              aria-label={navigation.sound}
              aria-pressed={soundOn}
              title={navigation.sound}
              onClick={sound.toggle}
            />
            {!isFirst && (
              <Button
                variant="ghost"
                size="sm"
                icon="restart"
                onClick={() => dispatch({ type: 'restart' })}
              >
                {navigation.restart}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main ref={main} tabIndex={-1} className={styles.main}>
        <StepScreen />
      </main>

      <footer className={styles.footer}>
        <div className={styles.bar}>
          {!isFirst && (
            <Button icon="back" onClick={() => dispatch({ type: 'back' })}>
              {navigation.back}
            </Button>
          )}
          {!isLast && blocker && (
            <p id={reasonId} className={styles.reason}>
              {navigation[blocker]}
            </p>
          )}
          {!isLast && (
            <Button
              variant="primary"
              iconEnd="arrow"
              className={styles.next}
              disabled={blocker !== null}
              aria-describedby={blocker ? reasonId : undefined}
              onClick={() => dispatch({ type: 'next' })}
            >
              {isFirst ? navigation.start : navigation.next}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
