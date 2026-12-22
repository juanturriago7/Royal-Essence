import { altProducto, type DatosProducto } from './productos';

export function mensajeConsulta(saludo: string, p: DatosProducto): string {
  return `${saludo}\n${altProducto(p)} (${p.variantes.map((v) => v.ref).join(', ')})`;
}

export function enlaceWhatsapp(numero: string, mensaje: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
