import type { ReactElement, ReactNode } from 'react';

export interface AppHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  right?: ReactNode;
  showBack?: boolean;
  onBackPress?: () => void;
  showOverflow?: boolean;
  onOverflowPress?: () => void;
}

declare function AppHeader(props: AppHeaderProps): ReactElement;
export default AppHeader;
