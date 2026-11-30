import { steps } from '../content/copy';
import { IntroScreen } from '../features/intro';
import { LeverageScreen } from '../features/leverage';
import { StrategyScreen } from '../features/strategy';
import { useJourney } from './JourneyProvider';

/**
 * Connects the current step's screen to the journey. Screens never read the journey
 * themselves: they get what they need as props, so they stay simple to test.
 */
export function StepScreen() {
  const { state, dispatch } = useJourney();

  switch (state.step) {
    case 'intro':
      return <IntroScreen />;
    case 'leverage':
      return <LeverageScreen />;
    case 'strategy':
      return (
        <StrategyScreen
          selectedId={state.optionId}
          actionCount={state.actionIds.length}
          onChoose={(optionId) => dispatch({ type: 'chooseStrategy', optionId })}
        />
      );
    default:
      // Built in N7 and N8.
      return <h1>{steps.find((s) => s.id === state.step)?.label}</h1>;
  }
}
