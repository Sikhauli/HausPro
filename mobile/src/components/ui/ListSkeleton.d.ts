import type { ReactNode } from 'react';
export interface ListSkeletonProps {
  rows?: number;
  variant?: 'cards' | 'timeline';
}
export default function ListSkeleton(props: ListSkeletonProps): ReactNode;
