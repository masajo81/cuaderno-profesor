// Fase 3: currículo y programación de cada materia (criterios, pesos, unidades).
// Los datos vienen de config/curriculo_AAAA-AA.json (privado, no se publica) y se guardan cifrados en el cuaderno.
import * as M from './model.js';

export function importarCurriculo(cfg) {
  if (cfg?.formato !== 'cuaderno-curriculo') throw new Error('No es un archivo de currículo del Cuaderno.');
  const c = cfg.curso_escolar;
  let n = 0;
  for (const [cod, m] of Object.entries(cfg.materias || {})) {
    const id = `${c}:${cod}`;
    if (!M.get('materias', id)) continue;            // solo materias que existen en el horario
    M.put('curriculo', { id, curso: c, materia: id, criterios: m.criterios || [], unidades: m.unidades || [],
      instrumentos: m.instrumentos || [], saberes: m.saberes || [], reparto: m.reparto || null, notas: m.notas || '', fuente: cfg.fuente || '' }, { silencioso: true });
    n++;
  }
  M.tocar();
  return n;
}

export const curriculoDe = materiaId => M.get('curriculo', materiaId);

// Avance de una clase: unidades dadas y unidad en curso.
export const avanceDe = claseId => M.get('avance', claseId) || { id: claseId, hechas: [], actual: null };
export function marcarUnidad(claseId, n, estado) {
  const a = avanceDe(claseId);
  const hechas = new Set(a.hechas || []);
  if (estado === 'hecha') { hechas.add(n); if (a.actual === n) a.actual = null; }
  else if (estado === 'actual') { hechas.delete(n); a.actual = n; }
  else { hechas.delete(n); if (a.actual === n) a.actual = null; }
  M.put('avance', { ...a, id: claseId, hechas: [...hechas].sort((x, y) => x - y) });
}

// Sesiones usadas por unidad (según lo anotado en el diario).
export function sesionesPorUnidad(claseId) {
  const r = {};
  for (const s of M.all('sesiones', s => s.clase === claseId && s.unidad != null)) r[s.unidad] = (r[s.unidad] || 0) + 1;
  return r;
}
