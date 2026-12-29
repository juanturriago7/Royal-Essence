// Where slide i stands on the circular arc when slide `activa` is at the centre.
export function lugarEnArco(i: number, activa: number, total: number) {
  const vuelta = (((i - activa) % total) + total) % total;
  const d = vuelta > total / 2 ? vuelta - total : vuelta;
  return { d, signo: Math.sign(d), lejos: Math.min(Math.abs(d), 4) };
}
