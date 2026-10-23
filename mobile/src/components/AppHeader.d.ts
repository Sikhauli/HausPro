import type { ReactNode } from 'react';

export type AppHeaderProps = {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  right?: ReactNode;
  showBack?: boolean;
  onBackPress?: () => void;
  showOverflow?: boolean;
  onOverflowPress?: () => void;
};

export default function AppHeader(props: AppHeaderProps): ReactNode;
