import { z } from 'zod';
import { apiFetch } from '../../lib/httpClient';
import { ENV } from '../../lib/env';
import { Platform } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';

const devicePlatform: 'ios' | 'android' | 'web' = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

export const RoleSchema = z.enum(['CLIENT', 'PRO', 'ADMIN']);
export type Role = z.infer<typeof RoleSchema>;

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  phone: z.string().nullable().optional(),
  username: z.string().nullable().optional(),
  role: RoleSchema,
  roleChosenAt: z.string().nullable().optional(),
  profile: z.object({
    userId: z.string(),
    fullName: z.string().nullable().optional(),
    avatarUrl: z.string().nullable().optional(),
    verificationStatus: z.string(),
    skills: z.array(z.string()).default([]),
  }).nullable().optional(),
});
export type User = z.infer<typeof UserSchema>;

export const JobSchema = z.object({
  id: z.string(), clientId: z.string(), title: z.string(), description: z.string(),
  location: z.string().nullable().optional(), amountCents: z.number().nullable().optional(),
  quote_count: z.number().int().nonnegative().optional(),
  currency: z.string().default('ZAR'), status: z.string(), createdAt: z.string(), updatedAt: z.string(),
  quotes: z.array(z.any()).optional(), escrow: z.any().nullable().optional(), paymentIntent: z.any().nullable().optional(),
  assets: z.array(z.object({ id: z.string(), kind: z.string(), url: z.string(), createdAt: z.string() })).default([]),
});
export type Job = z.infer<typeof JobSchema>;

export type Quote = { id:string; jobId:string; proId:string; amountCents:number; currency:string; estimatedHours?:number|null; message?:string|null; status:string; createdAt:string; updatedAt:string; pro?:User };
export type PortfolioItem = { id:string; proId:string; title:string; description?:string|null; imageUrl:string; createdAt:string };
export type ProPortfolio = { pro:{ id:string; username?:string|null; fullName?:string|null; avatarUrl?:string|null }; items:PortfolioItem[] };
export type Verification = { id:string; userId:string; status:string; phoneVerified:boolean; idAssetUrl?:string|null; selfieAssetUrl?:string|null; submittedAt?:string|null; reviewedAt?:string|null; reviewReason?:string|null; assets?:Array<{id:string;kind:string;url:string}> };
export type Notification = { id:string; jobId?:string|null; chatId?:string|null; type:string; title:string; body:string; data?:unknown; readAt?:string|null; createdAt:string };
export type Chat = { id:string; jobId?:string|null; updatedAt:string; job?:{id:string;title:string;status:string;disputes?:Array<{id:string}>}|null; counterpart?:{id:string;name:string;role:Role;avatarUrl?:string|null}|null; unreadCount?:number; canSend?:boolean; closedReason?:'DISPUTE'|'JOB_CLOSED'|null; participants:Array<{userId:string;user?:Pick<User,'id'|'username'>}>; messages?:Array<{id:string;body:string;senderId:string;createdAt:string}> };
export type Message = { id:string; chatId:string; senderId:string; body:string; createdAt:string; readAt?:string|null; sender?:Pick<User,'id'|'username'> };
export type ChatMessagesResponse = {items:Message[];canSend:boolean;closedReason:'DISPUTE'|'JOB_CLOSED'|null;nextCursor?:string|null};
export type AdminUser = { id:string; email:string; username?:string|null; role:Role; createdAt:string; profile?:{fullName?:string|null;verificationStatus?:string|null}|null };
export type AdminJob = Job & { client?:Pick<User,'id'|'email'|'username'>; quotes?:Quote[]; escrow?:unknown };
export type AdminVerification = Verification & { user?:User; assets?:Array<{id:string;kind:string;url:string}> };
export type AdminReport = { id:string; jobId:string; openedById:string; reason:string; status:string; resolutionNote?:string|null; createdAt:string; job?:Job };

export type AdminAnalyticsTrend = { date: string; newUsers: number; newJobs: number; paidPayments: number };
export type AdminAnalyticsResponse = {
  generatedAt: string;
  periodDays: number;
  summary: {
    totalUsers: number;
    totalJobs: number;
    paidPayments: number;
    pendingVerifications: number;
    openDisputes: number;
  };
  trends: AdminAnalyticsTrend[];
  usersByRole: Array<{ role: string; count: number }>;
  jobsByStatus: Array<{ status: string; count: number }>;
  paymentsByStatus: Array<{ status: string; count: number }>;
  escrowsByStatus: Array<{ status: string; count: number }>;
  disputesByStatus: Array<{ status: string; count: number }>;
  paidVolumeByCurrency: Array<{ currency: string; count: number; amountCents: number }>;
};
export type SupportTicketMessage = { id:string; ticketId:string; authorId:string; body:string; internal?:boolean; createdAt:string; author?:{id:string;role:string;profile?:{fullName?:string|null}|null} };
export type SupportTicket = { id:string; requesterId:string; subject:string; category:string; priority:'LOW'|'NORMAL'|'HIGH'; status:'OPEN'|'IN_PROGRESS'|'WAITING_ON_USER'|'RESOLVED'|'CLOSED'; createdAt:string; updatedAt:string; closedAt?:string|null; messages?:SupportTicketMessage[]; _count?:{messages:number} };


export type LedgerEntry = { id:string; idempotencyKey:string; type:string; accountCode:string; direction:'DEBIT'|'CREDIT'; jobId:string; paymentIntentId?:string|null; escrowId?:string|null; amountCents:number; currency:string; providerReference?:string|null; createdAt:string };
export type LedgerResponse = { items:LedgerEntry[]; page:number; pageSize:number; total:number; hasNextPage:boolean; reconciliation:Record<string,{debits:number;credits:number;balanced:boolean}> };

const unwrap = <T>(result: { data: T }) => result.data;

/**
 * API responses intentionally store private upload paths, not public URLs.
 * Resolve local signed paths against the API origin (not the web app or
 * device's current origin). S3 presigned URLs and blob/data URLs stay intact.
 */
const API_ORIGIN = ENV.apiUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  if (url.startsWith('/uploads/')) return `${API_ORIGIN}${url}`;
  return url;
}

function withResolvedJobMedia<T extends Job>(job: T): T {
  return {
    ...job,
    assets: (job.assets || []).map((asset) => ({
      ...asset,
      url: resolveMediaUrl(asset.url),
    })),
  };
}

const requestId = () => `mobile-${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** Convert native gallery images to a known JPEG payload before multipart upload.
 * iOS libraries can return HEIC bytes even when callers fall back to an image/jpeg
 * MIME type; the API intentionally accepts JPEG/PNG/WebP only.
 */
async function prepareUploadImage(uri: string, mimeType: string) {
  if (Platform.OS === 'web') return { uri, mimeType, extension: mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg' };
  const normalized = await ImageManipulator.manipulateAsync(uri, [], {
    compress: 0.85,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return { uri: normalized.uri, mimeType: 'image/jpeg', extension: 'jpg' };
}


export const typedApi = {
  auth: {
    login: async (identifier:string, password:string) => unwrap(await apiFetch<{accessToken:string;refreshToken:string;user:User}>('/auth/login',{method:'POST',body:JSON.stringify({identifier,password,devicePlatform})})),
    register: async (payload:Record<string,unknown>) => unwrap(await apiFetch<{accessToken:string;refreshToken:string;user:User}>('/auth/register',{method:'POST',body:JSON.stringify({...payload,devicePlatform})})),
    me: async () => unwrap(await apiFetch<User>('/auth/me')),
    sessions: async () => unwrap(await apiFetch<Array<{id:string;familyId:string;deviceId?:string|null;devicePlatform?:string|null;userAgent?:string|null;createdByIp?:string|null;createdAt:string;expiresAt:string}>>('/auth/sessions')),
    revokeSession: async (id:string) => unwrap(await apiFetch<{revoked:boolean}>(`/auth/sessions/${id}`,{method:'DELETE'})),
    logout: async (refreshToken?:string) => apiFetch('/auth/logout',{method:'POST',body:JSON.stringify(refreshToken?{refreshToken}:{})}),
    forgotPassword: async (email:string) => unwrap(await apiFetch<{accepted:boolean;message:string}>('/auth/forgot-password',{method:'POST',body:JSON.stringify({email})})),
    requestOtp: async (email:string) => unwrap(await apiFetch<{accepted:boolean;developmentCode?:string}>('/auth/otp/request',{method:'POST',body:JSON.stringify({email})})),
    verifyOtp: async (email:string,code:string) => unwrap(await apiFetch<{verified:boolean}>('/auth/otp/verify',{method:'POST',body:JSON.stringify({email,code})})),
    resetPasswordWithOtp: async (email:string,code:string,newPassword:string) => unwrap(await apiFetch<{reset:boolean}>('/auth/otp/reset',{method:'POST',body:JSON.stringify({email,code,newPassword})})),
  },
  profile: {
    me: async () => unwrap(await apiFetch<User['profile']>('/profiles/me')),
    update: async (payload:{fullName?:string;skills?:string[]}) => unwrap(await apiFetch<User['profile']>('/profiles/me',{method:'PATCH',body:JSON.stringify(payload)})),
    setRole: async (role:Exclude<Role,'ADMIN'>) => unwrap(await apiFetch<{id:string;role:Role;profile:User['profile']}>('/profiles/role',{method:'POST',body:JSON.stringify({role})})),
  },
  jobs: {
    list: async (params: {page?:number;pageSize?:number;search?:string;status?:string}={}) => {
      const result = unwrap(await apiFetch<{items:Job[];page:number;pageSize:number;total:number;hasNextPage:boolean}>('/jobs?'+Object.keys(params).filter(k=>params[k as keyof typeof params]!==undefined).map(k=>`${encodeURIComponent(k)}=${encodeURIComponent(String(params[k as keyof typeof params]))}`).join('&')));
      return { ...result, items: result.items.map(withResolvedJobMedia) };
    },
    get: async (id:string) => withResolvedJobMedia(unwrap(await apiFetch<Job>(`/jobs/${id}`))),
    create: async (payload:{title:string;description:string;location?:string;amountCents?:number;clientGeneratedUuid?:string}) => unwrap(await apiFetch<Job>('/jobs',{method:'POST',body:JSON.stringify(payload),headers:{'Idempotency-Key':payload.clientGeneratedUuid ?? requestId()}})),
    quotes: async (jobId:string) => unwrap(await apiFetch<Quote[]>(`/jobs/${jobId}/quotes`)),
    quote: async (jobId:string,payload:{amountCents:number;currency?:string;message?:string;estimatedHours?:number}) => unwrap(await apiFetch<Quote>(`/jobs/${jobId}/quotes`,{method:'POST',body:JSON.stringify(payload),headers:{'Idempotency-Key':requestId()}})),
    addImage: async (jobId:string, uri:string, mimeType: string = 'image/jpeg') => {
      const prepared = await prepareUploadImage(uri, mimeType);
      const form = new FormData();
      if (Platform.OS === 'web') {
        const blobRes = await fetch(prepared.uri);
        if (!blobRes.ok) throw new Error('Could not read the selected photo. Please choose it again.');
        const blob = await blobRes.blob();
        const file = new File([blob], `job-${Date.now()}.${prepared.extension}`, { type: prepared.mimeType });
        form.append('file', file);
      } else {
        form.append('file', { uri: prepared.uri, name: `job-${Date.now()}.${prepared.extension}`, type: prepared.mimeType } as any);
      }
      const result = unwrap(await apiFetch<{ id: string; kind: string; url: string; createdAt: string }>(`/jobs/${jobId}/images`, { method: 'POST', body: form }));
      return { ...result, url: resolveMediaUrl(result.url) };
    },
    acceptQuote: async (jobId:string,quoteId:string,expectedAmountCents:number) => unwrap(await apiFetch(`/jobs/${jobId}/accept-quote`,{method:'POST',body:JSON.stringify({p_quote_id:quoteId,expectedAmountCents}),headers:{'Idempotency-Key':requestId()}})),
    cancel: async (jobId:string,reason?:string) => unwrap(await apiFetch(`/jobs/${jobId}/cancel`,{method:'POST',body:JSON.stringify({reason}),headers:{'Idempotency-Key':requestId()}})),
  },
  payments: {
    create: async (jobId:string,quoteId:string) => unwrap(await apiFetch<{paymentIntentId:string;checkout_url:string|null;status:string;mode:'mock'|'real'}>('/payments',{method:'POST',body:JSON.stringify({jobId,quoteId}),headers:{'Idempotency-Key':requestId()}})),
    get: async (id:string) => unwrap(await apiFetch(`/payments/${id}`)),
    mockConfirm: async (id:string) => unwrap(await apiFetch(`/payments/${id}/mock-confirm`,{method:'POST'})),
    history: async () => unwrap(await apiFetch<Array<{id:string;jobId:string;amountCents:number;currency:string;status:string;createdAt:string;job?:{title:string;status:string};escrow?:{status:string}|null}>>('/payments/history')),
    payouts: async () => unwrap(await apiFetch<Array<{id:string;jobId:string;amountCents:number;currency:string;status:string;failureReason?:string|null;settledAt?:string|null;createdAt:string}>>('/payments/payouts')),
    refunds: async () => unwrap(await apiFetch<Array<{id:string;jobId:string;amountCents:number;currency:string;status:string;failureReason?:string|null;settledAt?:string|null;createdAt:string}>>('/payments/refunds')),
  },
  escrow: {
    get: async (id:string) => unwrap(await apiFetch(`/escrow/${id}`)),
    uploadProofPhoto: async (jobId: string, uri: string, mimeType: string = 'image/jpeg') => {
      const form = new FormData();
      form.append('jobId', jobId);
    
      const extension =
        mimeType === 'image/png' ? 'png'
        : mimeType === 'image/webp' ? 'webp'
        : 'jpg';
    
      if (Platform.OS === 'web') {
        // `uri` here is a blob: URL. Fetch it to get a real Blob/File.
        const blobRes = await fetch(uri);
        const blob = await blobRes.blob();
        const file = new File([blob], `proof-${Date.now()}.${extension}`, { type: mimeType });
        form.append('file', file);
      } else {
        // Native: RN's FormData understands { uri, name, type }
        const file = {
          uri,
          name: `proof-${Date.now()}.${extension}`,
          type: mimeType,
        } as any;
        form.append('file', file);
      }
      return unwrap(await apiFetch<{ url: string }>('/escrow/proof-photo', {
        method: 'POST',
        body: form,
      }));
    },
    proof: async (body:{jobId:string;photo_urls:string[]}) => unwrap(await apiFetch('/escrow/proof', {
      method:'POST',
      body:JSON.stringify(body),
      headers:{'Idempotency-Key':requestId()},
    })),
    confirm: async (escrowId:string) => unwrap(await apiFetch('/escrow/confirm-completion', {
      method:'POST',
      body:JSON.stringify({p_escrow_id:escrowId}),
      headers:{'Idempotency-Key':requestId()},
    })),
  },
  verification: {
    me: async () => unwrap(await apiFetch<Verification|null>('/verification/me')),
    create: async () => unwrap(await apiFetch<Verification>('/verification',{method:'POST'})),
    phone: async (code:string) => unwrap(await apiFetch<{verified:boolean}>('/verification/phone-otp',{method:'POST',body:JSON.stringify({code})})),
    resendPhone: async () => unwrap(await apiFetch<{accepted:boolean}>('/verification/phone-otp/resend',{method:'POST'})),
    submit: async (skills:string[]) => unwrap(await apiFetch('/verification/submit',{method:'POST',body:JSON.stringify({skills})})),
    upload: async (kind:'ID'|'SELFIE',uri:string,side?:'front'|'back') => { const form=new FormData(); form.append('kind',kind); if (side) form.append('side',side); form.append('file',{uri,name:`${kind.toLowerCase()}.jpg`,type:'image/jpeg'} as any); return unwrap(await apiFetch('/verification/photo',{method:'POST',body:form})); },
    verifyNow: async (input:{idNumber:string;frontUri:string;backUri:string;selfieUri:string}) => {
      const form = new FormData();
      form.append('idNumber', input.idNumber);
      const items = [{field:'front',uri:input.frontUri,label:'id-front'},{field:'back',uri:input.backUri,label:'id-back'},{field:'selfie',uri:input.selfieUri,label:'selfie'}];
      for (const item of items) {
        const prepared = await prepareUploadImage(item.uri, 'image/jpeg');
        if (Platform.OS === 'web') {
          const response = await fetch(prepared.uri);
          if (!response.ok) throw new Error('Could not read one of your photos. Please select it again.');
          const blob = await response.blob();
          form.append(item.field, new File([blob], `${item.label}.jpg`, {type:'image/jpeg'}));
        } else {
          form.append(item.field, {uri:prepared.uri,name:`${item.label}.jpg`,type:'image/jpeg'} as any);
        }
      }
      return unwrap(await apiFetch<{provider:string;mode:string;documentStatus:string;faceMatchStatus:string;providerApproved:boolean;nextStep:string;message:string}>('/verification/verify-now',{method:'POST',body:form}));
    },
  },
  portfolio: {
    mine: async () => unwrap(await apiFetch<ProPortfolio>('/portfolio/me')),
    forPro: async (proId:string) => unwrap(await apiFetch<ProPortfolio>(`/portfolio/pro/${proId}`)),
    create: async (title:string, description:string, uri:string, mimeType: string = 'image/jpeg') => {
      const prepared = await prepareUploadImage(uri, mimeType);
      const form = new FormData();
      if (Platform.OS === 'web') {
        const blobRes = await fetch(prepared.uri);
        if (!blobRes.ok) throw new Error('Could not read the selected portfolio photo. Please choose it again.');
        const blob = await blobRes.blob();
        const file = new File([blob], `portfolio-${Date.now()}.${prepared.extension}`, { type: prepared.mimeType });
        form.append('file', file);
      } else {
        form.append('file', { uri: prepared.uri, name: `portfolio-${Date.now()}.${prepared.extension}`, type: prepared.mimeType } as any);
      }
      form.append('title', title);
      if (description) form.append('description', description);
      return unwrap(await apiFetch<PortfolioItem>('/portfolio', { method: 'POST', body: form }));
    },
    remove: async (id:string) => unwrap(await apiFetch(`/portfolio/${id}`, { method: 'DELETE' })),
  },
  bank: {
    get: async () => unwrap(await apiFetch('/bank-account')),
    save: async (payload:{accountHolder:string;bankName:string;accountNumber?:string;branchCode:string;accountType?:'current'|'savings'|'transmission';currentPassword?:string}) => unwrap(await apiFetch('/bank-account',{method:'POST',body:JSON.stringify(payload),headers:{'Idempotency-Key':requestId()}})),
    listPaystackBanks: async () => unwrap(await apiFetch('/bank-account/paystack-banks')),
    verifyPaystackAccount: async (payload:{bankCode:string;holderType:'personal'|'business';documentType:'identityNumber'|'passportNumber'|'businessRegistrationNumber';documentNumber:string;currentPassword:string}) => unwrap(await apiFetch('/bank-account/verify-paystack',{method:'POST',body:JSON.stringify(payload),headers:{'Idempotency-Key':requestId()}})),
  },
  activity: {
    list: async () => unwrap(await apiFetch('/activity/list')),
    feed: async (limit=100) => unwrap(await apiFetch(`/activity?limit=${encodeURIComponent(String(limit))}`)),
    earnings: async () => unwrap(await apiFetch('/activity/earnings')),
    bids: async () => unwrap(await apiFetch('/activity/bids')),
  },
  disputes: {
    list: async () => unwrap(await apiFetch('/disputes')),
    get: async (id:string) => unwrap(await apiFetch(`/disputes/${id}`)),
    open: async (jobId:string,reason:string) => unwrap(await apiFetch('/disputes',{method:'POST',body:JSON.stringify({job_id:jobId,reason}),headers:{'Idempotency-Key':requestId()}})),
  },
  notifications: {
    list: async (cursor?:string) => unwrap(await apiFetch<{items:Notification[];unreadCount:number;nextCursor:string|null}>(`/notifications${cursor?`?cursor=${encodeURIComponent(cursor)}`:''}`)),
    registerDevice: async (token:string,platform:'ios'|'android') => unwrap(await apiFetch('/notifications/devices',{method:'POST',body:JSON.stringify({token,platform})})),
    removeDevice: async (id:string) => unwrap(await apiFetch(`/notifications/devices/${id}`,{method:'DELETE'})),
    removeCurrentDevice: async (token:string) => unwrap(await apiFetch('/notifications/devices/current',{method:'DELETE',body:JSON.stringify({token})})),
    read: async (id:string) => unwrap(await apiFetch(`/notifications/${id}/read`,{method:'PATCH'})),
    readAll: async () => unwrap(await apiFetch('/notifications/read-all',{method:'PATCH'})),
    remove: async (id:string) => unwrap(await apiFetch(`/notifications/${id}`,{method:'DELETE'})),
  },
  chats: {
    list: async () => unwrap(await apiFetch<Chat[]>('/chats')),
    get: async (chatId:string) => unwrap(await apiFetch<Chat>(`/chats/${chatId}`)),
    create: async (participantId:string,jobId?:string) => unwrap(await apiFetch<Chat>('/chats',{method:'POST',body:JSON.stringify({participantId,jobId})})),
    messages: async (chatId:string,before?:string) => unwrap(await apiFetch<ChatMessagesResponse>(`/chats/${chatId}/messages${before?`?before=${encodeURIComponent(before)}`:''}`)),
    send: async (chatId:string,body:string) => unwrap(await apiFetch<Message>(`/chats/${chatId}/messages`,{method:'POST',body:JSON.stringify({body})})),
    read: async (chatId:string) => unwrap(await apiFetch(`/chats/${chatId}/read`,{method:'PATCH'})),
  },
  preferences: {
    notifications: async () => unwrap(await apiFetch<{userId:string;pushEnabled:boolean;emailEnabled:boolean;smsEnabled:boolean;updatedAt:string}>('/preferences/notifications')),
    updateNotifications: async (patch:{pushEnabled?:boolean;emailEnabled?:boolean;smsEnabled?:boolean}) => unwrap(await apiFetch<{userId:string;pushEnabled:boolean;emailEnabled:boolean;smsEnabled:boolean;updatedAt:string}>('/preferences/notifications',{method:'PATCH',body:JSON.stringify(patch)})),
  },
  support: {
    list: async () => unwrap(await apiFetch<SupportTicket[]>('/support/tickets')),
    create: async (payload:{subject:string;category:'ACCOUNT'|'PAYMENT'|'JOB'|'VERIFICATION'|'SAFETY'|'OTHER';message:string;priority?:'LOW'|'NORMAL'|'HIGH'}) => unwrap(await apiFetch<SupportTicket>('/support/tickets',{method:'POST',body:JSON.stringify(payload),headers:{'Idempotency-Key':requestId()}})),
    get: async (id:string) => unwrap(await apiFetch<SupportTicket>(`/support/tickets/${id}`)),
    reply: async (id:string,body:string) => unwrap(await apiFetch(`/support/tickets/${id}/messages`,{method:'POST',body:JSON.stringify({body}),headers:{'Idempotency-Key':requestId()}})),
  },
  admin: {
    mfaSetup: async (currentPassword: string): Promise<{ secret: string; otpauthUrl: string; algorithm: string; digits: number; periodSeconds: number }> =>
      unwrap(await apiFetch('/admin/mfa/setup', { method: 'POST', body: JSON.stringify({ currentPassword }) })),
    mfaEnable: async (code: string): Promise<{ enabled: boolean; recoveryCodes: string[] }> =>
      unwrap(await apiFetch('/admin/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) })),
    mfaVerify: async (code: string): Promise<{ mfaToken: string; expiresInSeconds: number }> =>
      unwrap(await apiFetch('/admin/mfa/verify', { method: 'POST', body: JSON.stringify({ code }) })),
    dashboard: async () => unwrap(await apiFetch('/admin/dashboard')),
    analytics: async (days = 30): Promise<AdminAnalyticsResponse> => unwrap(await apiFetch<AdminAnalyticsResponse>(`/admin/analytics?days=${encodeURIComponent(String(days))}`)),
    users: async (): Promise<AdminUser[]> => unwrap(await apiFetch('/admin/users')),
    jobs: async (): Promise<AdminJob[]> => unwrap(await apiFetch('/admin/jobs')),
    verifications: async (): Promise<AdminVerification[]> => unwrap(await apiFetch('/admin/verifications')),
    reports: async (): Promise<AdminReport[]> => unwrap(await apiFetch('/admin/reports')),
    reconciliation: async () => unwrap(await apiFetch('/admin/reconciliation')),
    retryFailedPayout: async (id:string) => unwrap(await apiFetch(`/admin/reconciliation/payouts/${id}/retry`,{method:'POST'})),
    ledger: async (params:{page?:number;pageSize?:number;jobId?:string}={}):Promise<LedgerResponse> => {
      const query = Object.entries(params).filter(([,value])=>value!==undefined&&value!=='').map(([key,value])=>`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&');
      return unwrap(await apiFetch<LedgerResponse>(`/admin/ledger${query?`?${query}`:''}`));
    },
    reviewDispute: async (id:string,note:string) => unwrap(await apiFetch(`/admin/reports/${id}/review`,{method:'PATCH',body:JSON.stringify({note})})),
    resolveDisputeRelease: async (id:string,note:string) => unwrap(await apiFetch(`/admin/reports/${id}/resolve-release`,{method:'PATCH',body:JSON.stringify({note})})),
    resolveDisputeRefund: async (id:string,note:string) => unwrap(await apiFetch(`/admin/reports/${id}/resolve-refund`,{method:'PATCH',body:JSON.stringify({note})})),
    reviewVerification: async (id:string,status:'VERIFIED'|'REJECTED',reason?:string) => unwrap(await apiFetch(`/admin/verifications/${id}/review`,{method:'PATCH',body:JSON.stringify({status,reason})})),
    setUserRole: async (userId:string,role:Role) => unwrap(await apiFetch(`/admin/users/${userId}/role`,{method:'PATCH',body:JSON.stringify({role})})),
  },
};
