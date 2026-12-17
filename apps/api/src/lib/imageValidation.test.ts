import { describe, it, expect } from 'vitest';
import { detectAllowedImage } from './imageValidation';

describe('imageValidation - Magic Bytes', () => {
  it('accepts valid JPEG header', () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(detectAllowedImage(buf)).toEqual({ mimeType: 'image/jpeg', extension: '.jpg' });
  });

  it('accepts valid PNG header', () => {
    const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(detectAllowedImage(buf)).toEqual({ mimeType: 'image/png', extension: '.png' });
  });

  it('accepts valid WebP header', () => {
    const buf = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
    expect(detectAllowedImage(buf)).toEqual({ mimeType: 'image/webp', extension: '.webp' });
  });

  it('rejects SVG XML payloads (XSS vector)', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectAllowedImage(svg)).toBeNull();
  });

  it('rejects HTML or plain text disguised as an image', () => {
    const html = Buffer.from('<html><body><script>alert(1)</script></body></html>');
    expect(detectAllowedImage(html)).toBeNull();
  });
});
