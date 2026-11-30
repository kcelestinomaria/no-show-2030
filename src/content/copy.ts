// The event-time text for Screen A, adapted from the README FAQ. The intro,
// leverage point and reflection text are still to be added from the brief (L11).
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
