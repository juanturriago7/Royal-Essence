import { describe, expect, it } from 'vitest';
import { lugarEnArco } from '../../src/lib/arco';

describe('lugarEnArco', () => {
  it('wraps round both ways, so both sides have neighbours', () => {
    expect(lugarEnArco(0, 0, 11).d).toBe(0);
    expect(lugarEnArco(1, 0, 11).d).toBe(1);
    expect(lugarEnArco(10, 0, 11).d).toBe(-1);
    expect(lugarEnArco(0, 10, 11).d).toBe(1);
    expect(lugarEnArco(5, 0, 11).d).toBe(5);
    expect(lugarEnArco(6, 0, 11).d).toBe(-5);
  });
  it('gives the side and a distance capped at the hidden step', () => {
    expect(lugarEnArco(9, 0, 11)).toEqual({ d: -2, signo: -1, lejos: 2 });
    expect(lugarEnArco(5, 0, 11)).toEqual({ d: 5, signo: 1, lejos: 4 });
  });
});
