import { TERMS_VERSION } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import { AuthClientTypeHeaderSchema } from './client-type.schema';
import { LoginSchema } from './login.schema';
import { RegisterSchema } from './register.schema';

const validRegistration = {
  email: ' Student@Example.com ',
  displayName: 'A Student',
  password: 'focus1234',
  acceptTerms: true,
  termsVersion: TERMS_VERSION,
};

describe('RegisterSchema', () => {
  it('normalizes the email and accepts the current terms version', () => {
    expect(RegisterSchema.parse(validRegistration).email).toBe('student@example.com');
  });

  it('accepts any well-formed terms version so the service can flag outdated ones', () => {
    expect(RegisterSchema.parse({ ...validRegistration, termsVersion: '2020-01-01' })).toEqual(
      expect.objectContaining({ termsVersion: '2020-01-01' }),
    );
    expect(() => RegisterSchema.parse({ ...validRegistration, termsVersion: '' })).toThrow();
  });

  it('requires accepting the terms', () => {
    expect(() => RegisterSchema.parse({ ...validRegistration, acceptTerms: false })).toThrow();
  });
});

describe('LoginSchema', () => {
  it('does not apply the registration password policy to logins', () => {
    expect(LoginSchema.parse({ email: 'user@example.com', password: 'x' })).toEqual({
      email: 'user@example.com',
      password: 'x',
    });
  });
});

describe('AuthClientTypeHeaderSchema', () => {
  it('accepts the catalogued client types and rejects anything else', () => {
    expect(AuthClientTypeHeaderSchema.parse('EXTENSION')).toBe('EXTENSION');
    expect(AuthClientTypeHeaderSchema.parse('CAMERA_COMPANION')).toBe('CAMERA_COMPANION');
    for (const header of ['web', 'IOS', '']) {
      expect(AuthClientTypeHeaderSchema.safeParse(header).success).toBe(false);
    }
  });
});
