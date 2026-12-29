// Content strings may contain "\n" (line break) and *emphasis*.
export function segmentar(texto: string): { texto: string; enfasis: boolean }[][] {
  return texto.split('\n').map((linea) =>
    linea
      .split(/\*([^*]+)\*/)
      .map((parte, i) => ({ texto: parte, enfasis: i % 2 === 1 }))
      .filter((s) => s.texto !== ''),
  );
}

export function textoPlano(texto: string): string {
  return segmentar(texto)
    .map((linea) =>
      linea
        .map((s) => s.texto)
        .join('')
        .trim(),
    )
    .join(' ');
}
