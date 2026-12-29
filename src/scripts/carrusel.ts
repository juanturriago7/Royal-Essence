// Hero carousel: without this the list scrolls on its own; with it the slides
// stand on a circular arc, moved by arrows, arrow keys, swipe, drag and click.
import { lugarEnArco } from '../lib/arco';

const hero = document.querySelector<HTMLElement>('[data-hero]');

if (hero) {
  const lista = hero.querySelector<HTMLElement>('[data-lista]')!;
  const diapositivas = [...lista.querySelectorAll<HTMLElement>('[data-diapositiva]')];
  const anterior = hero.querySelector<HTMLButtonElement>('[data-anterior]')!;
  const siguiente = hero.querySelector<HTMLButtonElement>('[data-siguiente]')!;
  const cuenta = hero.querySelector<HTMLElement>('[data-contador-carrusel] strong')!;
  const anuncio = hero.querySelector<HTMLElement>('[data-anuncio]')!;
  const total = diapositivas.length;
  const controles = hero.querySelector<HTMLElement>('.controles')!;
  let activa = 0;

  const activar = (i: number) => {
    const foco = document.activeElement;
    activa = i;
    diapositivas.forEach((diapositiva, j) => {
      const { signo, lejos } = lugarEnArco(j, i, total);
      // Changing sides at the back happens without a transition.
      const antes = Number(diapositiva.style.getPropertyValue('--signo'));
      diapositiva.toggleAttribute('data-salto', antes * signo < 0 && lejos > 1);
      diapositiva.style.setProperty('--signo', String(signo));
      diapositiva.dataset['lejos'] = String(lejos);
      // Only the text is inert: a neighbouring bottle can still be clicked.
      diapositiva.querySelector('.ficha')!.toggleAttribute('inert', j !== i);
      if (j === i) {
        diapositiva.setAttribute('aria-current', 'true');
        diapositiva.removeAttribute('aria-hidden');
      } else {
        diapositiva.removeAttribute('aria-current');
        diapositiva.setAttribute('aria-hidden', 'true');
      }
    });
    cuenta.textContent = String(i + 1).padStart(2, '0');
    const actual = diapositivas[i]!;
    hero.style.setProperty('--tono', actual.dataset['tono']!);
    // Keeps focus from being dropped on the body.
    if (foco instanceof HTMLElement && lista.contains(foco) && foco !== lista) {
      if (!actual.contains(foco)) lista.focus({ preventScroll: true });
    }
  };

  const ir = (i: number) => {
    activar((i + total) % total);
    const nombre = diapositivas[activa]!.querySelector('[data-nombre]')!.textContent.trim();
    anuncio.textContent = `${nombre}, ${activa + 1} de ${total}`;
  };

  anterior.addEventListener('click', () => ir(activa - 1));
  siguiente.addEventListener('click', () => ir(activa + 1));
  for (const zona of [lista, controles]) {
    zona.addEventListener('keydown', (e) => {
      const paso = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!paso || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      ir(activa + paso);
    });
  }

  // Swipe and mouse drag. `touch-action: pan-y` leaves vertical swipes to the page.
  let inicio: { x: number; id: number } | null = null;
  let arrastrado = false;

  const terminar = () => {
    inicio = null;
    lista.classList.remove('arrastrando');
    lista.style.removeProperty('--arrastre');
  };
  // No click follows, so nothing is left to swallow.
  const cancelar = () => {
    terminar();
    arrastrado = false;
  };

  lista.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    arrastrado = false;
    // A press on a text link or button is a click, however much it shakes.
    if ((e.target as Element).closest('.ficha a, .ficha button')) return;
    inicio = { x: e.clientX, id: e.pointerId };
  });
  lista.addEventListener('pointermove', (e) => {
    if (!inicio || e.pointerId !== inicio.id) return;
    // Released outside before the pointer was captured: no pointerup arrived.
    if (!(e.buttons & 1)) return cancelar();
    const dx = e.clientX - inicio.x;
    if (!arrastrado) {
      // Fingers and pens wobble more than a mouse.
      if (Math.abs(dx) < (e.pointerType === 'mouse' ? 6 : 15)) return;
      arrastrado = true;
      lista.classList.add('arrastrando');
      lista.setPointerCapture(e.pointerId);
    }
    lista.style.setProperty('--arrastre', `${dx}px`);
  });
  lista.addEventListener('pointerup', (e) => {
    if (!inicio || e.pointerId !== inicio.id) return;
    const dx = e.clientX - inicio.x;
    terminar();
    if (!arrastrado) return;
    // The click that follows a drag is swallowed; a later keyboard one is not.
    setTimeout(() => (arrastrado = false));
    const centro = (d: HTMLElement) => {
      const caja = d.getBoundingClientRect();
      return caja.left + caja.width / 2;
    };
    const separacion = Math.abs(
      centro(diapositivas[(activa + 1) % total]!) - centro(diapositivas[activa]!),
    );
    let pasos = Math.round(-dx / separacion);
    // A short drag still moves one slide.
    if (pasos === 0 && Math.abs(dx) > 40) pasos = dx < 0 ? 1 : -1;
    if (pasos) ir(activa + Math.min(Math.max(pasos, -3), 3));
  });
  // The browser took the gesture to scroll the page.
  lista.addEventListener('pointercancel', cancelar);
  lista.addEventListener('dragstart', (e) => e.preventDefault());

  // Horizontal wheel or trackpad: one slide per gesture, momentum included.
  let recorrido = 0;
  let pasado = false;
  let pausa: ReturnType<typeof setTimeout>;
  lista.addEventListener(
    'wheel',
    (e) => {
      // Mostly vertical wheels and pinch zoom are left to the browser.
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      clearTimeout(pausa);
      pausa = setTimeout(() => {
        recorrido = 0;
        pasado = false;
      }, 200);
      if (pasado) return;
      // Some browsers report lines instead of pixels.
      recorrido += e.deltaX * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
      if (Math.abs(recorrido) < 30) return;
      pasado = true;
      ir(activa + Math.sign(recorrido));
    },
    { passive: false },
  );

  lista.addEventListener(
    'click',
    (e) => {
      const pulsada = (e.target as Element).closest<HTMLElement>('[data-diapositiva]');
      const i = pulsada ? diapositivas.indexOf(pulsada) : activa;
      const nuevaPestana = e.ctrlKey || e.metaKey || e.shiftKey;
      if (!arrastrado && (i === activa || nuevaPestana)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!arrastrado) ir(i);
    },
    true,
  );

  activar(0);
}
