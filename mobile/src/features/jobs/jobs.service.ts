import { typedApi, type Job, type Quote } from '../../core/api/client';
export const jobsService = {
  list: (params?: {page?:number;pageSize?:number;search?:string;status?:string}) => typedApi.jobs.list(params),
  get: (id:string) => typedApi.jobs.get(id),
  quotes: (id:string) => typedApi.jobs.quotes(id),
  create: (payload:{title:string;description:string;location?:string;amountCents?:number}) => typedApi.jobs.create(payload),
  submitQuote: (jobId:string,payload:{amountCents:number;currency?:string;message?:string}) => typedApi.jobs.quote(jobId,payload),
  acceptQuote: (jobId:string,quoteId:string,expectedAmountCents:number) => typedApi.jobs.acceptQuote(jobId,quoteId,expectedAmountCents),
};
export type { Job, Quote };
