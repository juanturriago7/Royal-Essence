import { normalizar } from './normalizar';

export function limpiarCiudad(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim().slice(0, 60).trimEnd();
}

export function costoEnvio(
  ciudad: string,
  tarifas: { ciudad: string; costo: number }[],
): number | null {
  const buscada = normalizar(limpiarCiudad(ciudad));
  if (buscada === '') return null;
  return tarifas.find((t) => normalizar(t.ciudad) === buscada)?.costo ?? null;
}
