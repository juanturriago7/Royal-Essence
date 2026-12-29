import { normalizar } from './normalizar';

export function limpiarCiudad(texto: string): string {
  // Lone surrogates break encodeURIComponent; cutting by code points never creates one.
  const limpio = texto
    .replace(/\p{Cs}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(limpio).slice(0, 60).join('').trimEnd();
}

export function costoEnvio(
  ciudad: string,
  tarifas: { ciudad: string; costo: number }[],
): number | null {
  const buscada = normalizar(limpiarCiudad(ciudad));
  if (buscada === '') return null;
  return tarifas.find((t) => normalizar(t.ciudad) === buscada)?.costo ?? null;
}
