// Wires the static and island markup to the stores: data-agregar, data-favorito,
// data-abrir-bolsa and data-contador-bolsa.
import { unidades } from '../lib/bolsa';
import { $bolsa, $bolsaAbierta, agregar } from '../stores/bolsa';
import { $favoritos, alternarFavorito } from '../stores/favoritos';

const todos = (selector: string) => document.querySelectorAll<HTMLElement>(selector);

document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  // A link inside the menu popover does not close it by itself.
  const menu = e.target.closest('a')?.closest<HTMLElement>('[popover]');
  if (menu?.matches(':popover-open')) menu.hidePopover();

  const control = e.target.closest<HTMLElement>(
    '[data-agregar], [data-favorito], [data-abrir-bolsa]',
  );
  if (!control) return;
  const { agregar: sku, favorito } = control.dataset;
  if (sku) agregar(sku);
  else if (favorito) alternarFavorito(favorito);
  else $bolsaAbierta.set(true);
});

$bolsa.subscribe((bolsa) => {
  const n = unidades(bolsa);
  for (const contador of todos('[data-contador-bolsa]')) {
    contador.textContent = String(n);
    contador.hidden = n === 0;
    contador
      .closest('button')
      ?.setAttribute('aria-label', `Bolsa, ${n} ${n === 1 ? 'producto' : 'productos'}`);
  }
});

$favoritos.subscribe((favoritos) => {
  for (const boton of todos('[data-favorito]')) {
    boton.setAttribute('aria-pressed', String(favoritos.includes(boton.dataset['favorito']!)));
  }
});

// Buttons stay invisible until here, so that no click is lost.
document.documentElement.classList.add('interactivo');
