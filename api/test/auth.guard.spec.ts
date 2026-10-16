import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtGuard } from '../src/common/auth';

describe('JwtGuard', () => {
  const makeContext = (authorization?: string): ExecutionContext => {
    const request: any = { headers: { authorization } };
    return {
      switchToHttp: () => ({ getRequest: () => request }),
    } as ExecutionContext;
  };

  it('rejects missing bearer tokens', () => {
    const guard = new JwtGuard({ verify: jest.fn() } as unknown as JwtService);
    expect(() => guard.canActivate(makeContext())).toThrow(UnauthorizedException);
  });

  it('attaches a verified user to the request', () => {
    const jwt = { verify: jest.fn().mockReturnValue({ sub: 'u1', email: 'a@b.com', role: 'CLIENT' }) };
    const guard = new JwtGuard(jwt as unknown as JwtService);
    const context = makeContext('Bearer token');
    expect(guard.canActivate(context)).toBe(true);
    expect(jwt.verify).toHaveBeenCalledWith('token');
  });
});
