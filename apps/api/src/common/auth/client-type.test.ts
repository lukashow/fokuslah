import { describe, expect, it } from 'vitest';
import { AppException } from '../errors/app.exception';
import { parseClientType } from './client-type';

describe('parseClientType', () => {
  it('treats an absent header as a web client', () => {
    expect(parseClientType(undefined)).toBe('WEB');
  });

  it('accepts every catalogued client type', () => {
    expect(parseClientType('WEB')).toBe('WEB');
    expect(parseClientType('EXTENSION')).toBe('EXTENSION');
    expect(parseClientType('ANDROID')).toBe('ANDROID');
    expect(parseClientType('CAMERA_COMPANION')).toBe('CAMERA_COMPANION');
  });

  it('rejects an unknown or empty header instead of casting it', () => {
    for (const header of ['IOS', 'web', '', ['EXTENSION', 'WEB']]) {
      expect(() => parseClientType(header)).toThrow(AppException);
      expect(() => parseClientType(header)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_FAILED' }),
      );
    }
  });
});
