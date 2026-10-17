import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { API } from '../lib/api';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { secureSession } from '../core/storage/secureSession';
import { onSessionExpired } from '../lib/sessionEvents';
import { Platform } from 'react-native';
import { typedApi } from '../core/api/client';
import { queryClient } from '../core/query/client';

const AuthContext = createContext(undefined);

function clearPrivateCache() {
  void queryClient.cancelQueries();
  queryClient.clear();
}

function normalizeUser(user) {
  if (!user) return null;

  const profile = user.profile;

  return {
    ...user,
    role: typeof user.role === 'string'
      ? user.role.toLowerCase()
      : '',
    roleChosenAt: user.roleChosenAt ?? null,

    profile: profile
      ? {
          ...profile,

          // Preserve the original API shape as well as the app shape.
          full_name: profile.fullName ?? null,
          avatar_url: profile.avatarUrl ?? null,
          verification_status: profile.verificationStatus ?? null,
          user_id: profile.userId ?? null,
        }
      : null,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  // Prevent an old request from overwriting newer auth state.
  const requestIdRef = useRef(0);
  const userRef = useRef(user);
  userRef.current = user;

  const loadUser = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    setStatus('loading');

    try {
      const response = await API.auth.me();

      // Ignore stale responses.
      if (requestId !== requestIdRef.current) {
        return null;
      }

      const nextUser = normalizeUser(response?.data);
      const previousUserId = userRef.current?.id ?? null;
      const nextUserId = nextUser?.id ?? null;
      if (previousUserId !== nextUserId) clearPrivateCache();

      setUser(nextUser);
      setStatus(nextUser ? 'authenticated' : 'unauthenticated');

      return nextUser;
    } catch (error) {
      // Ignore stale errors too.
      if (requestId !== requestIdRef.current) {
        return null;
      }

      if (error?.status === 401 || error?.status === 403) {
        clearPrivateCache();
        await secureSession.clear();
        setUser(null);
        setStatus('unauthenticated');
      } else {
        // A temporary network/server failure is not proof that the session expired.
        setStatus(userRef.current ? 'authenticated' : 'unauthenticated');
      }

      // Don't expose auth/network details to the UI.
      // Log only in development.
      if (__DEV__) {
        console.error('Auth initialization failed:', error);
      }

      return null;
    }
  }, []);

  useEffect(() => {
    loadUser();
    const unsubscribe = onSessionExpired(() => {
      requestIdRef.current += 1;
      clearPrivateCache();
      setUser(null);
      setStatus('unauthenticated');
    });

    // Invalidate an in-flight request on unmount.
    return () => {
      unsubscribe();
      requestIdRef.current += 1;
    };
  }, [loadUser]);

  const refresh = useCallback(() => {
    return loadUser();
  }, [loadUser]);

  const signOut = useCallback(async () => {
    // Invalidate any pending / stale request first.
    requestIdRef.current += 1;
    clearPrivateCache();
    setUser(null);
    setStatus('unauthenticated');

    try {
      if (user && ['ios', 'android'].includes(Platform.OS)) {
        try {
          const permissions = await Notifications.getPermissionsAsync();
          const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
          if (permissions.status === 'granted' && projectId) {
            const token = await Notifications.getExpoPushTokenAsync({ projectId });
            await typedApi.notifications.removeCurrentDevice(token.data);
          }
        } catch (error) { if (__DEV__) console.warn('Could not unregister push token during logout'); }
      }
      await API.auth.logout();
    } catch (error) {
      if (__DEV__) {
        console.error('Logout failed:', error);
      }
    } finally {
      // Always clear local auth state, even if remote logout fails.
      clearPrivateCache();
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      profile: user?.profile ?? null,

      // Keep the session semantic rather than pretending
      // `true` is an access token.
      session:
        status === 'authenticated'
          ? { user }
          : null,

      loading: status === 'loading',
      authenticated: status === 'authenticated',

      refresh,
      refreshProfile: refresh,
      signOut,
    }),
    [user, status, refresh, signOut]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error(
      'useAuth must be used within an AuthProvider'
    );
  }

  return context;
}
