import { VerifyNowService } from './verifynow.service';

function validIdFromPrefix(prefix: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    let digit = Number(prefix[i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return prefix + String((10 - (sum % 10)) % 10);
}

describe('VerifyNowService South African ID validation', () => {
  it('accepts a correctly checksummed 13-digit ID number', () => {
    expect(VerifyNowService.isValidSouthAfricanId(validIdFromPrefix('800101500908'))).toBe(true);
  });

  it('rejects incorrect checksums and malformed input', () => {
    const valid = validIdFromPrefix('800101500908');
    const wrongChecksum = valid.slice(0, 12) + String((Number(valid[12]) + 1) % 10);
    expect(VerifyNowService.isValidSouthAfricanId(wrongChecksum)).toBe(false);
    expect(VerifyNowService.isValidSouthAfricanId(valid.slice(0, 12))).toBe(false);
    expect(VerifyNowService.isValidSouthAfricanId('8001AB5009087')).toBe(false);
  });

  it('rejects impossible month and day values', () => {
    expect(VerifyNowService.isValidSouthAfricanId(validIdFromPrefix('801301500908'))).toBe(false);
    expect(VerifyNowService.isValidSouthAfricanId(validIdFromPrefix('800132500908'))).toBe(false);
  });
});
