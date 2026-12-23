import { persistentAtom } from '@nanostores/persistent';

// Kept as typed, so that spaces survive in the text field; cleaned where it is used.
export const $ciudad = persistentAtom<string>('re:ciudad', '', {
  encode: String,
  decode: (texto) => texto.slice(0, 80),
});
