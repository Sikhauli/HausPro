export interface SafeUser {
    id: string;
    email: string;
    phone: string | null;
    username: string | null;
    role: 'client' | 'pro' | 'admin';
    roleChosenAt: Date | null;
    profile: SafeProfile | null;
  }
  
  export interface SafeProfile {
    userId: string;
    fullName: string | null;
    avatarUrl: string | null;
    verificationStatus: string;
    skills: string[];
  }
  
  export interface AuthResult {
    accessToken: string;
    refreshToken: string;
    user: SafeUser;
  }
  
  export interface DeviceContext {
    deviceId?: string;
    devicePlatform?: 'ios' | 'android' | 'web';
    userAgent?: string;
    ip?: string;
  }