export type ApiError = {
  statusCode: number;
  code: string;
  message: string;
  correlationId?: string;
  details?: Record<string, unknown>;
};

export type ApiEnvelope<T> = {
  data: T;
  meta?: {
    requestId?: string;
    page?: number;
    pageSize?: number;
    total?: number;
  };
};

export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasNextPage: boolean;
};
