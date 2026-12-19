import { describe, expect, it } from 'vitest';
import { formatImageCounter } from './formatImageCounter';

describe('formatImageCounter', () => {
  it('pads both sides to two digits', () => {
    expect(formatImageCounter(1, 3)).toBe('01 / 03');
    expect(formatImageCounter(1, 1)).toBe('01 / 01');
  });

  it('keeps three-digit counts intact', () => {
    expect(formatImageCounter(10, 12)).toBe('10 / 12');
    expect(formatImageCounter(100, 120)).toBe('100 / 120');
  });
});
