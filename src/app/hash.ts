import { initialJourney, sanitize, type JourneyState } from './journey';

// The journey in the URL hash, so refresh, the back button and shared links work.
// Format: #/<step>?strategy=<option id>&actions=<action id>,<action id>

export function toHash({ step, optionId, actionIds }: JourneyState): string {
  const params = new URLSearchParams();
  if (optionId) params.set('strategy', optionId);
  if (actionIds.length > 0) params.set('actions', actionIds.join(','));
  const query = params.toString().replace(/%2C/g, ',');
  return `#/${step}${query ? `?${query}` : ''}`;
}

/** Reads a hash written by `toHash`. Anything unknown or out of order is made valid. */
export function fromHash(hash: string): JourneyState {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  return sanitize({
    step: path || initialJourney.step,
    optionId: params.get('strategy'),
    actionIds: params.get('actions')?.split(',').filter(Boolean) ?? [],
  });
}
