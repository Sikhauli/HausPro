import type { ReactElement, ReactNode } from 'react';

export interface AuthProfile {
  userId?: string | null;
  fullName?: string | null;
  full_name?: string | null;
  avatarUrl?: string | null;
  avatar_url?: string | null;
  verificationStatus?: string | null;
  verification_status?: string | null;
  skills?: string[];
  [key: string]: unknown;
}

export interface AuthUser {
  id: string;
  email?: string;
  phone?: string | null;
  username?: string | null;
  role?: string;
  roleChosenAt?: string | null;
  profile?: AuthProfile | null;
  [key: string]: unknown;
}

export interface AuthContextValue {
  user: AuthUser | null;
  profile: AuthProfile | null;
  session: { user: AuthUser } | null;
  loading: boolean;
  authenticated: boolean;
  refresh: () => Promise<AuthUser | null>;
  refreshProfile: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
}

export function AuthProvider(props: { children: ReactNode }): ReactElement;
export function useAuth(): AuthContextValue;
