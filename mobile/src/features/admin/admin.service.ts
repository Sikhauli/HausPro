import { typedApi, type Role } from '../../core/api/client';
export const adminService = { dashboard:typedApi.admin.dashboard, users:typedApi.admin.users, jobs:typedApi.admin.jobs, verifications:typedApi.admin.verifications, reports:typedApi.admin.reports, reviewVerification:typedApi.admin.reviewVerification, setUserRole:(id:string,role:Role)=>typedApi.admin.setUserRole(id,role) };
