import { persistentAtom } from '@nanostores/persistent';

// The text comes from storage, so nothing in it is trusted.
function decodificar(texto: string): string[] {
  try {
    const valor: unknown = JSON.parse(texto);
    if (!Array.isArray(valor) || !valor.every((v) => typeof v === 'string')) return [];
    return [...new Set(valor)];
  } catch {
    return [];
  }
}

export const $favoritos = persistentAtom<string[]>('re:favoritos', [], {
  encode: JSON.stringify,
  decode: decodificar,
});

export function alternarFavorito(slug: string): void {
  const actual = $favoritos.get();
  $favoritos.set(actual.includes(slug) ? actual.filter((s) => s !== slug) : [...actual, slug]);
}
