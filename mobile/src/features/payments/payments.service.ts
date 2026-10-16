import { typedApi } from '../../core/api/client';
export const paymentsService = { create:(jobId:string,quoteId:string)=>typedApi.payments.create(jobId,quoteId), get:(id:string)=>typedApi.payments.get(id), mockConfirm:(id:string)=>typedApi.payments.mockConfirm(id) };
