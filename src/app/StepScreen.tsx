import { ActionsScreen } from '../features/actions';
import { ConsequencesScreen } from '../features/consequences';
import { IntroScreen } from '../features/intro';
import { LeverageScreen } from '../features/leverage';
import { StrategyScreen } from '../features/strategy';
import { SystemMapView } from '../features/system-map';
import { useJourney } from './JourneyProvider';

/**
 * Connects the current step's screen to the journey. Screens never read the journey
 * themselves: they get what they need as props, so they stay simple to test. Screens
 * that combine features, such as Screen C with the map, get the other feature as a prop.
 */
export function StepScreen() {
  const { state, dispatch, option, actions } = useJourney();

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

    case 'actions':
      // The journey never reaches this step without a strategy; the check is for TypeScript.
      if (!option) return null;
      return (
        <ActionsScreen
          option={option}
          actions={actions}
          onToggle={(actionId) => dispatch({ type: 'toggleAction', actionId })}
          map={<SystemMapView option={option} actions={actions} />}
        />
      );

    case 'consequences':
      if (!option) return null;
      return (
        <ConsequencesScreen
          option={option}
          actions={actions}
          onTryAnother={() => dispatch({ type: 'goTo', step: 'strategy' })}
          onRestart={() => dispatch({ type: 'restart' })}
        />
      );
  }
}
