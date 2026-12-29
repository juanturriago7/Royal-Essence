import { persistentAtom } from '@nanostores/persistent';

export type Consentimiento = '' | 'aceptado' | 'rechazado';

export const $consentimiento = persistentAtom<Consentimiento>('re:consentimiento', '', {
  encode: (valor) => valor,
  // Anything unexpected in storage means no decision yet.
  decode: (texto) => (texto === 'aceptado' || texto === 'rechazado' ? texto : ''),
});
