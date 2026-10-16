import { typedApi, type Verification } from '../../core/api/client';
export const verificationService = {
  getMine: () => typedApi.verification.me(),
  start: () => typedApi.verification.create(),
  verifyPhone: (code:string) => typedApi.verification.phone(code),
  resendPhone: () => typedApi.verification.resendPhone(),
  upload: (kind:'ID'|'SELFIE',uri:string) => typedApi.verification.upload(kind,uri),
  submit: (skills:string[]) => typedApi.verification.submit(skills),
};
export type { Verification };
