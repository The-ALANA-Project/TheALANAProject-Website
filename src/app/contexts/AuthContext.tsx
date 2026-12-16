import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { clearStoredGuardianSession, revokeGuardianSession, setGuardianSessionRenewer } from '../services/guardianApi';

export type UserRole = 'visitor' | 'apprentice' | 'specialist' | 'guardian';

export interface Web3AuthState {
  role: UserRole;
  address: `0x${string}` | undefined;
  isAuthenticated: boolean;
  isConnected: boolean;
  isLoading: boolean;
  guardianSessionStatus: 'idle' | 'checking' | 'authorizing' | 'authorized' | 'error';
  guardianSessionError: string | null;
}

export type WalletModalOptions = { view?: 'Account' | 'Connect' };

export interface Web3Actions {
  open: (options?: WalletModalOptions) => void;
  disconnect: () => void;
  authorizeGuardian: () => Promise<void>;
  clearGuardianAuthorization: () => void;
}

interface AuthContextType extends Web3AuthState {
  authorizeGuardian: () => Promise<void>;
  clearGuardianAuthorization: () => void;
  hasRole: (requiredRole: UserRole | UserRole[]) => boolean;
  /** Loads the wallet runtime if needed, then opens the connect modal. */
  openWalletModal: (options?: WalletModalOptions) => void;
  disconnectWallet: () => void;
  /** Loads the wallet runtime without opening anything (e.g. for /admin). */
  ensureWeb3: () => void;
}

// The wallet stack (wagmi + Reown AppKit) is large, so it is loaded on demand.
const Web3Runtime = lazy(() => import('./Web3Runtime'));

const INITIAL_STATE: Web3AuthState = {
  role: 'visitor',
  address: undefined,
  isAuthenticated: false,
  isConnected: false,
  isLoading: false,
  guardianSessionStatus: 'idle',
  guardianSessionError: null,
};

const HIERARCHY: Record<UserRole, number> = {
  visitor: 0,
  apprentice: 1,
  specialist: 2,
  guardian: 3,
};

/** True when a wallet session was saved by a previous visit and should reconnect. */
function hasSavedWalletSession() {
  try {
    if (localStorage.getItem('wagmi.recentConnectorId')) return true;
    const raw = localStorage.getItem('wagmi.store');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.state?.current);
  } catch {
    return false;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => typeof window !== 'undefined' && hasSavedWalletSession());
  const [state, setState] = useState<Web3AuthState>(INITIAL_STATE);
  const actionsRef = useRef<Web3Actions | null>(null);
  const pendingOpenRef = useRef<WalletModalOptions | null>(null);

  const registerActions = useCallback((actions: Web3Actions | null) => {
    actionsRef.current = actions;
    if (actions && pendingOpenRef.current) {
      const options = pendingOpenRef.current;
      pendingOpenRef.current = null;
      actions.open(options);
    }
  }, []);

  const ensureWeb3 = useCallback(() => setEnabled(true), []);

  const openWalletModal = useCallback((options: WalletModalOptions = {}) => {
    if (actionsRef.current) {
      actionsRef.current.open(options);
      return;
    }
    pendingOpenRef.current = options;
    setEnabled(true);
  }, []);

  const disconnectWallet = useCallback(() => {
    void revokeGuardianSession();
    actionsRef.current?.disconnect();
  }, []);

  const authorizeGuardian = useCallback(async () => {
    if (!actionsRef.current) throw new Error('Connect a wallet first');
    await actionsRef.current.authorizeGuardian();
  }, []);

  useEffect(() => {
    setGuardianSessionRenewer(authorizeGuardian);
    return () => setGuardianSessionRenewer(null);
  }, [authorizeGuardian]);

  const clearGuardianAuthorization = useCallback(() => {
    if (actionsRef.current) actionsRef.current.clearGuardianAuthorization();
    else clearStoredGuardianSession();
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      ...state,
      authorizeGuardian,
      clearGuardianAuthorization,
      openWalletModal,
      disconnectWallet,
      ensureWeb3,
      hasRole: (requiredRole) =>
        Array.isArray(requiredRole)
          ? requiredRole.includes(state.role)
          : HIERARCHY[state.role] >= HIERARCHY[requiredRole],
    }),
    [state, authorizeGuardian, clearGuardianAuthorization, openWalletModal, disconnectWallet, ensureWeb3],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {enabled && (
        <Suspense fallback={null}>
          <Web3Runtime onState={setState} registerActions={registerActions} />
        </Suspense>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
