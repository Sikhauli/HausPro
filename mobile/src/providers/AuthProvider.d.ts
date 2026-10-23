import type { ReactNode } from 'react';
import type { User } from '../core/api/client';

export type AuthRole = 'client' | 'pro' | 'admin' | '';
export type AuthProfile = NonNullable<User['profile']> & {
  full_name?: string | null;
  avatar_url?: string | null;
  verification_status?: string | null;
  user_id?: string | null;
};
export type AuthUser = Omit<User, 'role' | 'profile'> & {
  role: AuthRole;
  profile: AuthProfile | null;
};

export function AuthProvider(props: { children?: ReactNode }): ReactNode;
export function useAuth(): {
  user: AuthUser | null;
  profile: AuthProfile | null;
  session: { user: AuthUser } | null;
  loading: boolean;
  authenticated: boolean;
  refresh: () => Promise<AuthUser | null>;
  refreshProfile: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
};
