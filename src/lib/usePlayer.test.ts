import type { SupabaseClient } from '@supabase/supabase-js';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePlayer } from './usePlayer';

function signedOutClient() {
  const unsubscribe = vi.fn();
  const client = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe } } }),
    },
  };
  return { client: client as unknown as SupabaseClient, unsubscribe };
}

describe('usePlayer', () => {
  it('is offline without a backend', () => {
    const { result } = renderHook(() => usePlayer(null));
    expect(result.current.state).toEqual({ status: 'offline' });
  });

  it('loads, then reports a signed-out browser, and stops listening on unmount', async () => {
    const { client, unsubscribe } = signedOutClient();
    const { result, unmount } = renderHook(() => usePlayer(client));
    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toEqual({ status: 'signed-out' }));
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
