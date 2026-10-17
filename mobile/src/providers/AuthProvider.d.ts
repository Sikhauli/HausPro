import type { ReactNode } from 'react';

export interface AuthProfile {
  [key: string]: any;
  id?: string;
  userId?: string;
  fullName?: string | null;
  full_name?: string | null;
  avatarUrl?: string | null;
  avatar_url?: string | null;
  verificationStatus?: string | null;
  verification_status?: string | null;
  skills?: string[];
}

export interface AuthUser {
  [key: string]: any;
  id: string;
  email?: string;
  username?: string | null;
  role: string;
  roleChosenAt?: string | null;
  profile?: AuthProfile | null;
}

export interface AuthContextValue {
  user: AuthUser | null;
  profile: AuthProfile | null;
  session: { user: AuthUser | null } | null;
  loading: boolean;
  authenticated: boolean;
  refresh: () => Promise<AuthUser | null>;
  refreshProfile: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
}

export declare function AuthProvider(props: { children?: ReactNode }): ReactNode;
export declare function useAuth(): AuthContextValue;
