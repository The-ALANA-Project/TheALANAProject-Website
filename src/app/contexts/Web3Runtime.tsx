import { useCallback, useEffect, useRef, useState } from 'react';
import { WagmiProvider, useAccount, useDisconnect, useReadContracts, useSignMessage } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAppKit } from '@reown/appkit/react';
import { optimism } from '@reown/appkit/networks';
import { NFT_CONTRACTS, unlockKeyAbi, wagmiConfig } from '../config/web3';
import {
  clearStoredGuardianSession,
  getStoredGuardianSession,
  requestGuardianNonce,
  storeGuardianSession,
  validateGuardianSession,
  verifyGuardianSignature,
} from '../services/guardianApi';
import type { UserRole, Web3Actions, Web3AuthState } from './AuthContext';

/**
 * Heavy wallet runtime (wagmi + Reown AppKit). Loaded lazily by AuthProvider so
 * the wallet stack stays out of the initial bundle.
 */
const queryClient = new QueryClient();

function Web3Bridge({
  onState,
  registerActions,
}: {
  onState: (state: Web3AuthState) => void;
  registerActions: (actions: Web3Actions | null) => void;
}) {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { open } = useAppKit();
  const { disconnect } = useDisconnect();

  const [guardianSessionStatus, setGuardianSessionStatus] =
    useState<Web3AuthState['guardianSessionStatus']>('idle');
  const [guardianSessionError, setGuardianSessionError] = useState<string | null>(null);

  const { data, isLoading: isReading } = useReadContracts({
    allowFailure: true,
    contracts: address
      ? [NFT_CONTRACTS.guardian, NFT_CONTRACTS.specialist, NFT_CONTRACTS.apprentice].map(
          (contract) => ({
            address: contract,
            abi: unlockKeyAbi,
            functionName: 'getHasValidKey' as const,
            args: [address] as const,
            chainId: optimism.id,
          }),
        )
      : [],
    query: { enabled: Boolean(address) },
  });

  let role: UserRole = 'visitor';
  if (address && data) {
    const [guardian, specialist, apprentice] = data;
    if (guardian?.status === 'success' && guardian.result === true) role = 'guardian';
    else if (specialist?.status === 'success' && specialist.result === true) role = 'specialist';
    else if (apprentice?.status === 'success' && apprentice.result === true) role = 'apprentice';
  }
  const isLoading = isConnected && isReading;

  useEffect(() => {
    const stored = getStoredGuardianSession();
    // While the wallet is still reconnecting after a reload there is no address yet:
    // keep the saved session and wait.
    if (!address || !stored) {
      setGuardianSessionStatus('idle');
      return;
    }
    if (stored.walletAddress.toLowerCase() !== address.toLowerCase()) {
      clearStoredGuardianSession();
      setGuardianSessionStatus('idle');
      return;
    }

    let cancelled = false;
    setGuardianSessionStatus('checking');
    validateGuardianSession()
      .then(() => {
        if (!cancelled) setGuardianSessionStatus('authorized');
      })
      .catch((error) => {
        if (!cancelled) {
          clearStoredGuardianSession();
          setGuardianSessionStatus('error');
          setGuardianSessionError(error instanceof Error ? error.message : 'Guardian session expired');
        }
      });
    return () => { cancelled = true; };
  }, [address]);

  useEffect(() => {
    const handleSessionCleared = () => {
      setGuardianSessionStatus('idle');
      setGuardianSessionError('Guardian authorization expired. Reconnect when you are ready.');
    };
    window.addEventListener('alana-guardian-session-cleared', handleSessionCleared);
    return () => window.removeEventListener('alana-guardian-session-cleared', handleSessionCleared);
  }, []);

  const authorizeGuardian = useCallback(async () => {
    // Guardians, Specialists and Apprentices may sign in; the server decides what each can change.
    if (!address || role === 'visitor') {
      throw new Error('An active Nucleus membership is required');
    }

    setGuardianSessionStatus('authorizing');
    setGuardianSessionError(null);
    try {
      const { message } = await requestGuardianNonce(address);
      const signature = await signMessageAsync({ message });
      const session = await verifyGuardianSignature({
        walletAddress: address,
        message,
        signature,
      });
      storeGuardianSession(session);
      setGuardianSessionStatus('authorized');
    } catch (error) {
      clearStoredGuardianSession();
      const message = error instanceof Error ? error.message : 'Guardian authorization failed';
      setGuardianSessionStatus('error');
      setGuardianSessionError(message);
      throw error;
    }
  }, [address, role, signMessageAsync]);

  const clearGuardianAuthorization = useCallback(() => {
    clearStoredGuardianSession();
    setGuardianSessionStatus('idle');
    setGuardianSessionError(null);
  }, []);

  // Publish stable wrappers that always call the latest hook functions, so the
  // parent never re-renders in a loop from unstable function identities.
  const latest = useRef({ open, disconnect, authorizeGuardian, clearGuardianAuthorization });
  latest.current = { open, disconnect, authorizeGuardian, clearGuardianAuthorization };

  useEffect(() => {
    registerActions({
      open: (options) => void latest.current.open(options),
      disconnect: () => latest.current.disconnect(),
      authorizeGuardian: () => latest.current.authorizeGuardian(),
      clearGuardianAuthorization: () => latest.current.clearGuardianAuthorization(),
    });
    return () => registerActions(null);
  }, [registerActions]);

  useEffect(() => {
    onState({
      role,
      address,
      isAuthenticated: role !== 'visitor',
      isConnected,
      isLoading,
      guardianSessionStatus,
      guardianSessionError,
    });
  }, [role, address, isConnected, isLoading, guardianSessionStatus, guardianSessionError, onState]);

  return null;
}

export default function Web3Runtime(props: {
  onState: (state: Web3AuthState) => void;
  registerActions: (actions: Web3Actions | null) => void;
}) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <Web3Bridge {...props} />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
