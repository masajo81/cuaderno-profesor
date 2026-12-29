// Modelo de datos. Cada registro lleva id y "mod" (última modificación).
// Al sincronizar dos dispositivos gana siempre la versión más reciente de cada registro.
// Los borrados se marcan (del: true) para que también se sincronicen.
export const COLS = ['cursos', 'materias', 'grupos', 'clases', 'horario', 'alumnos', 'sesiones', 'notas', 'tareas', 'calendario', 'curriculo', 'avance', 'pruebas', 'calif', 'ponderacion', 'rubricas',
  'tut_fichas', 'tut_contactos', 'tut_convivencia', 'tut_obs', 'tut_agenda', 'tut_planos', 'tut_evals', 'stilus_faltas', 'reuniones', 'plantillas', 'historico', 'tut_cuest', 'reu_adjuntos', 'diversidad', 'practica', 'pendientes', 'decisiones'];

export let S = vacio();
const listeners = new Set();

function vacio() { return { formato: 'cuaderno-datos', version: 1, col: Object.fromEntries(COLS.map(c => [c, {}])) }; }

export function reset() { S = vacio(); }
export function cargar(obj) {
  S = vacio();
  if (obj?.formato !== 'cuaderno-datos') throw new Error('Formato de datos desconocido.');
  for (const c of COLS) S.col[c] = { ...(obj.col?.[c] || {}) };
}
export const onChange = fn => listeners.add(fn);
const avisar = () => listeners.forEach(fn => fn());

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Modo revisión: no se guarda nada (devuelve el registro sin almacenarlo)
let soloLectura = false, alBloquear = null;
export const fijarSoloLectura = (v, fn) => { soloLectura = !!v; alBloquear = fn || null; };
export const esSoloLectura = () => soloLectura;
export function put(col, rec, { silencioso = false } = {}) {
  if (soloLectura) { alBloquear?.(); return { ...rec, id: rec.id || uid() }; }
  const r = { ...rec, id: rec.id || uid(), mod: Date.now() };
  delete r.del;
  S.col[col][r.id] = r;
  if (!silencioso) avisar();
  return r;
}
export function borrar(col, id) {
  if (soloLectura) { alBloquear?.(); return; }
  const r = S.col[col][id];
  if (!r) return;
  S.col[col][id] = { id, del: true, mod: Date.now() };
  avisar();
}
export const get = (col, id) => { const r = S.col[col][id]; return r && !r.del ? r : null; };
export const all = (col, f) => Object.values(S.col[col]).filter(r => !r.del && (!f || f(r)));
export const tocar = () => avisar();

// Fusiona otro estado en el actual. Devuelve cuántos registros han cambiado.
export function fusionar(otro) {
  if (otro?.formato !== 'cuaderno-datos') throw new Error('Formato de datos desconocido.');
  let n = 0;
  for (const c of COLS) for (const r of Object.values(otro.col?.[c] || {})) {
    const cur = S.col[c][r.id];
    if (!cur || r.mod > cur.mod) { S.col[c][r.id] = r; n++; }
  }
  return n;
}

// Huella para saber si dos estados son iguales (sin comparar todo el contenido).
export function huella(obj = S) {
  let n = 0, max = 0;
  for (const c of COLS) for (const r of Object.values(obj.col?.[c] || {})) { n++; if (r.mod > max) max = r.mod; }
  return `${n}:${max}`;
}

// ---------- utilidades de fechas ----------
export const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
export const DIAS_TXT = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes' };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export function cursoDeFecha(d = new Date()) { const y = d.getFullYear(); return d.getMonth() >= 8 ? `${y}-${String(y + 1 - 2000).padStart(2, '0')}` : `${y - 1}-${String(y - 2000).padStart(2, '0')}`; }
