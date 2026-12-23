import { subtotal, type Linea } from './bolsa';
import { limpiarCiudad } from './envio';
import { formatearPrecio } from './precios';
import { altProducto, type DatosProducto } from './productos';
import type { Descuento } from './promociones';

export interface Pedido {
  saludo: string;
  cierre: string;
  marca: string;
  lineas: Linea[];
  descuento: Descuento | null;
  ciudad: string;
  envio: number | null;
}

export function mensajePedido(p: Pedido): string {
  const bruto = subtotal(p.lineas);
  const neto = bruto - (p.descuento?.valor ?? 0);
  const cuentas = [`Subtotal: ${formatearPrecio(bruto)}`];
  if (p.descuento) {
    cuentas.push(
      `Descuento (${p.descuento.titulo}): -${formatearPrecio(p.descuento.valor)}`,
      `Total sin envío: ${formatearPrecio(neto)}`,
    );
  }
  cuentas.push(
    `Ciudad: ${limpiarCiudad(p.ciudad) || 'por confirmar'}`,
    `Envío: ${p.envio === null ? 'por confirmar' : formatearPrecio(p.envio)}`,
  );
  if (p.envio !== null) cuentas.push(`Total: ${formatearPrecio(neto + p.envio)}`);

  const lineas = p.lineas.map(
    (l) =>
      `${l.cantidad} x ${l.marca} ${l.nombre}, ${l.ml} ml (${l.ref}): ${formatearPrecio(l.precio * l.cantidad)}`,
  );
  return [
    p.saludo.replaceAll('{marca}', () => p.marca),
    lineas.join('\n'),
    cuentas.join('\n'),
    p.cierre,
  ].join('\n\n');
}

export function mensajeConsulta(saludo: string, p: DatosProducto): string {
  return `${saludo}\n${altProducto(p)} (${p.variantes.map((v) => v.ref).join(', ')})`;
}

export function enlaceWhatsapp(numero: string, mensaje: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
