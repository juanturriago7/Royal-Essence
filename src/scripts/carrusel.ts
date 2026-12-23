// Hero carousel: the list already scrolls on its own; this adds the active
// slide, arrows, arrow keys and dragging with the mouse.
const hero = document.querySelector<HTMLElement>('[data-hero]');

if (hero) {
  const lista = hero.querySelector<HTMLElement>('[data-lista]')!;
  const diapositivas = [...lista.querySelectorAll<HTMLElement>('[data-diapositiva]')];
  const anterior = hero.querySelector<HTMLButtonElement>('[data-anterior]')!;
  const siguiente = hero.querySelector<HTMLButtonElement>('[data-siguiente]')!;
  const cuenta = hero.querySelector<HTMLElement>('[data-contador-carrusel] strong')!;
  const anuncio = hero.querySelector<HTMLElement>('[data-anuncio]')!;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)');

  let activa = 0;
  // Set while the script scrolls, so the slides passed on the way are ignored.
  let destino: number | null = null;

  const activar = (i: number) => {
    const foco = document.activeElement;
    activa = i;
    diapositivas.forEach((d, j) => {
      d.toggleAttribute('inert', j !== i);
      if (j === i) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
    anterior.disabled = i === 0;
    siguiente.disabled = i === diapositivas.length - 1;
    cuenta.textContent = String(i + 1).padStart(2, '0');
    const actual = diapositivas[i]!;
    hero.style.setProperty('--tono', actual.dataset['tono']!);

    // Keeps focus from being dropped on the body.
    if (foco === anterior && anterior.disabled) siguiente.focus();
    else if (foco === siguiente && siguiente.disabled) anterior.focus();
    else if (foco instanceof HTMLElement && lista.contains(foco) && foco !== lista) {
      if (!actual.contains(foco)) lista.focus({ preventScroll: true });
    }
  };

  const anunciar = () => {
    const nombre = diapositivas[activa]!.querySelector('[data-nombre]')!.textContent.trim();
    anuncio.textContent = `${nombre}, ${activa + 1} de ${diapositivas.length}`;
  };

  const posicion = (i: number) => {
    const d = diapositivas[i]!;
    const caja = d.getBoundingClientRect();
    const marco = lista.getBoundingClientRect();
    const delta = caja.left + caja.width / 2 - (marco.left + marco.width / 2);
    return Math.min(Math.max(lista.scrollLeft + delta, 0), lista.scrollWidth - lista.clientWidth);
  };

  const ir = (i: number) => {
    if (i < 0 || i >= diapositivas.length) return;
    destino = i;
    activar(i);
    anunciar();
    lista.scrollTo({ left: posicion(i), behavior: reducido.matches ? 'instant' : 'smooth' });
  };

  // A band one slide-width narrower than the list: whatever crosses it is active.
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const i = diapositivas.indexOf(e.target as HTMLElement);
        if (destino === null) {
          if (i !== activa) {
            activar(i);
            anunciar();
          }
        } else if (i === destino) destino = null;
      }
    },
    { root: lista, rootMargin: '0px -49.5% 0px -49.5%' },
  );
  for (const d of diapositivas) observador.observe(d);

  // Any scroll by the visitor takes over from the script.
  for (const evento of ['pointerdown', 'wheel', 'touchstart'] as const) {
    lista.addEventListener(evento, () => (destino = null), { passive: true });
  }
  lista.addEventListener('scrollend', () => (destino = null));

  anterior.addEventListener('click', () => ir(activa - 1));
  siguiente.addEventListener('click', () => ir(activa + 1));
  hero.addEventListener('keydown', (e) => {
    const paso = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!paso || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    ir(activa + paso);
  });

  // Mouse only: touch and pen already scroll natively.
  let inicio: { x: number; scroll: number; desde: number } | null = null;
  let arrastrado = false;

  lista.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    arrastrado = false;
    inicio = { x: e.clientX, scroll: lista.scrollLeft, desde: activa };
  });
  lista.addEventListener('pointermove', (e) => {
    if (!inicio) return;
    const dx = e.clientX - inicio.x;
    if (!arrastrado) {
      if (Math.abs(dx) < 6) return;
      arrastrado = true;
      lista.classList.add('arrastrando');
      lista.setPointerCapture(e.pointerId);
    }
    lista.scrollLeft = inicio.scroll - dx;
  });
  const soltar = (e: PointerEvent) => {
    if (!inicio) return;
    const { x, desde } = inicio;
    inicio = null;
    if (!arrastrado) return;
    // Snapping comes back once the slide is in place, or it would jump there.
    const restaurar = () => lista.classList.remove('arrastrando');
    const dx = e.clientX - x;
    const marco = lista.getBoundingClientRect();
    const distancia = (d: HTMLElement) => {
      const caja = d.getBoundingClientRect();
      return Math.abs(caja.left + caja.width / 2 - (marco.left + marco.width / 2));
    };
    const distancias = diapositivas.map(distancia);
    let i = distancias.indexOf(Math.min(...distancias));
    // A short drag still moves one slide.
    if (i === desde && Math.abs(dx) > 40) i = desde + (dx < 0 ? 1 : -1);
    i = Math.min(Math.max(i, 0), diapositivas.length - 1);
    if (Math.abs(posicion(i) - lista.scrollLeft) < 1) restaurar();
    else lista.addEventListener('scrollend', restaurar, { once: true });
    ir(i);
  };
  lista.addEventListener('pointerup', soltar);
  lista.addEventListener('pointercancel', soltar);
  lista.addEventListener('dragstart', (e) => e.preventDefault());
  lista.addEventListener(
    'click',
    (e) => {
      if (!arrastrado) return;
      arrastrado = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );

  activar(0);
}
