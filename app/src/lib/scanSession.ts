// Module-level session state: today's completed scan survives tab switches
// (resets on page refresh, which is what the demo wants).
import type { CystWatchResult } from './cystWatch';

export const scanSession: {
  completed: boolean;
  savedCount: number | null;
  watch: CystWatchResult | null;
} = {
  completed: false,
  savedCount: null,
  watch: null,
};

export const shareSession: { sharedWith: string | null } = { sharedWith: null };

export const deviceSession: { selected: string } = { selected: 'Pulsenmore ES' };

// The connected provider is session-scoped: first-run connect flow on refresh.
export const careSession: { provider: string | null } = { provider: null };
