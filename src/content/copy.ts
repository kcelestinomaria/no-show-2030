import type { ConsequenceCategory } from '../domain/types';

// Event-time text is adapted from the README FAQ. Intro and leverage text come from the brief.

export const appName = 'No-Show 2030';

/** The journey's steps, in order. The app derives its step ids from this list. */
export const steps = [
  { id: 'intro', label: 'Intro' },
  { id: 'leverage', label: 'Leverage' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'actions', label: 'Actions' },
  { id: 'consequences', label: 'Consequences' },
] as const;

export const navigation = {
  back: 'Back',
  next: 'Next',
  restart: 'Restart',
  /** Shown next to a disabled Next button, so the player knows what to do. */
  needsStrategy: 'Choose a strategy to continue.',
  needsAction: 'Choose at least one action to continue.',
} as const;

export const intro = {
  title: 'No-Show 2030: Can You Save Scania Without Selling More Trucks?',
  paragraphs: [
    'You are Scania’s new strategic leadership team.',
    'Scania has invested heavily in electric long-haul trucks, but sales are below expectations. The company still needs to achieve its economic and carbon reduction targets.',
    'Your challenge is to rethink Scania’s role in the freight transport system and explore new ways to create economic value without relying solely on selling more trucks or increasing road freight activity.',
  ],
} as const;

export const leverage = {
  title: 'Decoupling Economic Value Creation from Freight and Truck Sales Growth',
  basis: 'Based on African Time Philosophy: event-based',
  text: 'Scania cannot achieve its economic and environmental goals simply by setting future targets or producing more electric trucks. Real transformation requires changes in business activities, relationships, and the wider freight transport system.',
  optionsIntro: 'There are four strategies you could use to intervene.',
} as const;

export const eventTime = {
  title: 'A date is not a future. An event is.',
  intro:
    'There are two ways to plan for change. One starts from a date and works backwards. The other asks what is already happening and builds on that.',
  linear: {
    title: 'Planning by date',
    text: 'Time is an empty line, and a year like 2030 is a place you can plan to arrive at. Pick the date, then work out what must be built by then.',
  },
  event: {
    title: 'Planning by event',
    text: 'Time is made of events. The near future is thick with what is already under way. The far future is empty until something happens in it.',
  },
  states: {
    thin: { label: 'Thin', text: 'A date on a plan. Nothing is happening yet.' },
    adjacent: {
      label: 'Adjacent',
      text: 'A pilot or a letter of intent. Something is partly under way.',
    },
    'in-motion': { label: 'In motion', text: 'It is actually happening.' },
  },
  source:
    'The event-time idea draws on the Kenyan philosopher John S. Mbiti, African Religions and Philosophy (1969).',
  caution:
    'This is one philosopher’s account, and others, such as Kwame Gyekye, have challenged it. Africa has many ideas of time, and both kinds of planning exist everywhere. It has nothing to do with the stereotype of “African time” as being late.',
} as const;

export const consequenceCategories = {
  economic: 'Economic Value',
  environmental: 'Environmental Value',
  system: 'System Changes',
  risk: 'Risks and Trade-offs',
} as const satisfies Record<ConsequenceCategory, string>;

export const reflection = {
  title: 'Can your choices achieve both economic and environmental goals?',
  questions: [
    'Where does Scania’s income come from now, if not from selling more trucks?',
    'Which consequences depend on events that are still thin?',
    'Which of those events can Scania start itself, and which belong to someone else?',
    'Who benefits, and who carries the risk?',
  ],
} as const;
