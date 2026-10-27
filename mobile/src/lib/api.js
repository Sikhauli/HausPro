import { typedApi } from '../core/api/client';
import { secureSession } from '../core/storage/secureSession';

export const API = {
  auth: {
    signIn: async (payload) => { const data = await typedApi.auth.login(payload.identifier, payload.password); await secureSession.set(data.accessToken, data.refreshToken); return { data }; },
    signUp: async (payload) => { const data = await typedApi.auth.register(payload); await secureSession.set(data.accessToken, data.refreshToken); return { data }; },
    signOut: async () => { try { await typedApi.auth.logout(await secureSession.getRefreshToken()); } finally { await secureSession.clear(); } },
    me: async () => ({ data: await typedApi.auth.me() }),
    resetPassword: async (email) => ({ data: await typedApi.auth.forgotPassword(email) }),
    requestOtp: async (email) => ({ data: await typedApi.auth.requestOtp(email) }),
    verifyOtp: async (email,code) => ({ data: await typedApi.auth.verifyOtp(email,code) }),
    resetPasswordWithOtp: async (email,code,newPassword) => ({ data: await typedApi.auth.resetPasswordWithOtp(email,code,newPassword) }),
  },
  onboarding: { setRole: async (role) => ({ data: await typedApi.profile.setRole(String(role).toUpperCase()) }) },
  verification: {
    create: async () => ({ data: await typedApi.verification.create() }),
    updatePhone: async (input) => ({ data: await typedApi.verification.phone(typeof input === 'string' ? input : input?.code) }),
    resendPhoneCode: async () => ({ data: await typedApi.verification.resendPhone() }),
    submit: async (payload) => ({ data: await typedApi.verification.submit(payload.skills || []) }),
    getMine: async () => ({ data: await typedApi.verification.me() }),
    uploadPhoto: async ({ kind, uri, side }) => ({ data: await typedApi.verification.upload(kind === 'id' ? 'ID' : 'SELFIE', uri, side) }),
    verifyNow: async (payload) => ({ data: await typedApi.verification.verifyNow(payload) }),
  },
  jobs: {
    list: async ({ 
      page=0,
      pageSize=20,
      search,
      status 
    }={}) => { 
      const data=await typedApi.jobs.list({
        page,
        pageSize,
        search,
        status
      }); 
      return {
        data:data.items, 
        meta:data
      }; 
    },
    
    get: async (id) => ({ data: await typedApi.jobs.get(id) }),

    create: async (payload) => ({ data: await typedApi.jobs.create(payload) }),

    quotes: async (jobId) => ({ data: (await typedApi.jobs.quotes(jobId)).map(q => ({...q, amount_cents:q.amountCents, pro_name:q.pro?.profile?.fullName || q.pro?.username || q.pro?.email || 'Professional', job_id:q.jobId, pro_id:q.proId})) }),

    createQuote: async ({ jobId, amountCents, message, currency = 'ZAR', estimatedHours }) =>
      ({ data: await typedApi.jobs.quote(jobId, { amountCents, currency, message, estimatedHours }) }),
    
    acceptQuote: async (payload) => ({ data: await typedApi.jobs.acceptQuote(payload.p_job_id,payload.p_quote_id,payload.expectedAmountCents) }),
    cancel: async ({jobId,reason}) => ({data:await typedApi.jobs.cancel(jobId,reason)}),
  },
  payments: { create: async (payload) => ({ data: await typedApi.payments.create(payload.jobId,payload.quoteId) }), getIntent: async (id) => ({data:await typedApi.payments.get(id)}), mockConfirm: async(id)=>({data:await typedApi.payments.mockConfirm(id)}) },
  escrow: {
    get: async(id)=>({data:await typedApi.escrow.get(id)}),
    uploadProofPhoto: async (jobId, uri, mimeType) => {
      return {
        data: await typedApi.escrow.uploadProofPhoto(jobId, uri, mimeType),
      }
    },
    submitProof: async (p) => ({
      data: await typedApi.escrow.proof({ jobId: p.jobId, photo_urls: p.photo_urls }),
    }),
    confirmCompletion: async(p)=>({data:await typedApi.escrow.confirm(p.p_escrow_id)}) 
  },
  earnings: { 
    list: async()=>({data:await typedApi.activity.earnings()}), 
    summary: async()=>{ const items=await typedApi.activity.earnings(); 
    const available=items.filter(x=>x.status==='RELEASED').reduce((s,x)=>s+Number(x.amountCents||0)/100,0); 
    const pending=items.filter(x=>!['RELEASED','REFUNDED'].includes(x.status)).reduce((s,x)=>s+Number(x.amountCents||0)/100,0); 
    return {data:{available,pending,items}}; } 
  },
  bids: { list: async()=>({data:(await typedApi.activity.bids()).map(q=>({...q,job_id:q.jobId,job_title:q.job?.title,amount:q.amountCents/100,quote_amount:q.amountCents/100,created_at:q.createdAt,note:q.message}))}) },
  activity: { list: async()=>({data:await typedApi.activity.feed()}) },
  portfolio: {
    mine: async () => ({ data: await typedApi.portfolio.mine() }),
    forPro: async (proId) => ({ data: await typedApi.portfolio.forPro(proId) }),
    add: async ({ title, description, uri, mimeType }) => ({ data: await typedApi.portfolio.create(title, description, uri, mimeType) }),
    remove: async (id) => ({ data: await typedApi.portfolio.remove(id) }),
  },
  chats: { list: async()=>({data:await typedApi.chats.list()}), create: async(participantId,jobId)=>({data:await typedApi.chats.create(participantId,jobId)}) },
  disputes: { open: async(p)=>({data:await typedApi.disputes.open(p.job_id,p.reason)}), get: async(id)=>({data:await typedApi.disputes.get(id)}) },
  bank: {
    get: async()=>{const a=await typedApi.bank.get();return {data:a?{...a,account_holder:a.accountHolder,bank_name:a.bankName,account_number:'',account_number_last4:a.accountNumberLast4,branch_code:a.branchCode,account_type:a.accountType,account_type_confirmed:!!a.accountTypeConfirmedAt,payout_hold_until:a.payoutHoldUntil,paystack_account_verified:!!a.paystackAccountVerified,paystack_account_verified_at:a.paystackAccountVerifiedAt,updated_at:a.updatedAt}:null}},
    save: async(p)=>({data:await typedApi.bank.save({accountHolder:p.account_holder,bankName:p.bank_name,accountNumber:/^\d{6,20}$/.test(String(p.account_number||''))?p.account_number:undefined,branchCode:p.branch_code,accountType:p.account_type,currentPassword:p.currentPassword})}),
    listPaystackBanks: async()=>({data:await typedApi.bank.listPaystackBanks()}),
    verifyPaystackAccount: async(p)=>({data:await typedApi.bank.verifyPaystackAccount({bankCode:p.bank_code,holderType:p.holder_type,documentType:p.document_type,documentNumber:p.document_number,currentPassword:p.current_password})}),
  },
};
export default API;
