// Cálculo de notas del semestre en curso. Vive aquí para que la vista de
// Semestre y el Dashboard (al aprobar una materia) usen exactamente la misma
// fórmula.

export const PESOS_DEFAULT = [150, 150, 200];

export function migrateCortes(cortes) {
  if (!cortes || cortes.length === 0) {
    return PESOS_DEFAULT.map((peso, i) => ({ nombre: `Corte ${i + 1}`, peso, items: [] }));
  }
  const legacyPct = cortes.reduce((s, c) => s + (parseFloat(c.peso) || 0), 0) === 100;
  return cortes.map((c, i) => {
    if (c.items) {
      return legacyPct ? { ...c, peso: PESOS_DEFAULT[i] ?? c.peso } : c;
    }
    const peso = legacyPct ? (PESOS_DEFAULT[i] ?? c.peso) : parseFloat(c.peso) || 100;
    return {
      nombre: c.nombre || `Corte ${i + 1}`,
      peso,
      items: c.nota !== "" && c.nota !== undefined
        ? [{ nombre: "Evaluación", nota: Math.round((Number(c.nota) / 500) * peso), notaMax: peso }]
        : [],
    };
  });
}

export function calcCorteNota(items) {
  if (!items || items.length === 0) return null;
  let suma = 0, contados = 0;
  items.forEach(({ nota }) => {
    const n = parseFloat(nota);
    if (!isNaN(n)) { suma += n; contados++; }
  });
  return contados > 0 ? Number(suma.toFixed(1)) : null;
}

export function calcNotaFinal(cortes) {
  if (!cortes || cortes.length === 0) return null;
  let sumaPts = 0, sumaPeso = 0, tieneNotas = false;
  cortes.forEach((c) => {
    const p = parseFloat(c.peso);
    if (!isNaN(p) && p > 0) sumaPeso += p;
    const pts = calcCorteNota(c.items);
    if (pts !== null) { sumaPts += pts; tieneNotas = true; }
  });
  if (sumaPeso === 0 || !tieneNotas) return null;
  return Number(((sumaPts / sumaPeso) * 500).toFixed(1));
}

export function calcPuntosMateria(cortes) {
  let obtenidos = 0;
  let total = 0;
  let tieneNota = false;

  cortes.forEach(corte => {
    (corte.items || []).forEach(item => {
      const nota = parseFloat(item.nota);
      const notaMax = parseFloat(item.notaMax) || parseFloat(corte.peso);
      if (!Number.isNaN(nota)) {
        obtenidos += nota;
        tieneNota = true;
      }
      if (!Number.isNaN(notaMax) && notaMax > 0) total += notaMax;
    });
  });

  return tieneNota || total > 0 ? { obtenidos, total } : null;
}
