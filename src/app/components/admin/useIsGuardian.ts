import { useAuth } from '../../contexts/AuthContext';

/**
 * True for Nucleus Guardians. Specialists and Apprentices can view the whole panel but cannot
 * publish or change community data. This only shapes the interface: the server enforces it.
 */
export function useIsGuardian(): boolean {
  return useAuth().role === 'guardian';
}
