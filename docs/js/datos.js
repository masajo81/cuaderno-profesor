// Consultas sobre los datos: cursos, clases, alumnado, asistencia y notas formateadas.
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import { cursoId } from './estado.js';
import { h } from './ui.js';

// ======================================================================
// Datos derivados
// ======================================================================
export const curso = () => M.get('cursos', cursoId);
export const clasesCurso = () => M.all('clases', c => c.curso === cursoId).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
export const gruposCurso = () => M.all('grupos', g => g.curso === cursoId).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
export const alumnosDe = gid => M.all('alumnos', a => a.grupo === gid).sort((a, b) => (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es'));
export const colorClase = cl => M.get('materias', cl?.materia)?.color || '#9aa5b5';
export const sesionesDe = cid => M.all('sesiones', s => s.clase === cid).sort((a, b) => (b.fecha + String(b.franja).padStart(2, '0')).localeCompare(a.fecha + String(a.franja).padStart(2, '0')));
export function ultimaSesion(cid, fecha, franja) {
  return sesionesDe(cid).find(s => (s.fecha < fecha || (s.fecha === fecha && Number(s.franja) < Number(franja))) && (s.hecho || s.pendiente));
}
export const franjaInfo = n => curso()?.franjas?.find(f => String(f.n) === String(n));

// ---------- Fase 2: asistencia, marcas y tareas ----------
export const ESTADOS = { F: { txt: 'Falta', cls: 'f' }, R: { txt: 'Retraso', cls: 'r' }, J: { txt: 'Justificada', cls: 'j' } };
export const MARCAS = { '+': { txt: 'Positivo', ico: '👍' }, '-': { txt: 'Negativo', ico: '👎' }, T: { txt: 'Sin tarea', ico: '📕' }, M: { txt: 'Sin material', ico: '🎒' } };
export const nombreAl = a => `${a.apellidos ? a.apellidos + ', ' : ''}${a.nombre}`;
// noCursa: clases que el alumno NO cursa (p. ej. de tu tutoria pero sin tu materia): solo salen en el grupo y en tutoria.
export const cursa = (a, cl) => !(a.noCursa || []).includes(cl.id);
export const alumnosClase = cl => cl.grupos.flatMap(g => alumnosDe(g).filter(a => cursa(a, cl)).map(a => ({ ...a, g: M.get('grupos', g)?.nombre })))
  .sort((a, b) => (a.apellidos + a.nombre).localeCompare(b.apellidos + b.nombre, 'es'));
// Color de cada grupo en clases con varios (Arte: 2.º D azul, 2.º E verde)
export const PALETA_GRUPO = ['#2f7fd8', '#2a9d5c', '#d9822b', '#8e5bc8', '#c94b6d'];
export function colorGrupo(gid) {
  const g = M.get('grupos', gid); if (g?.color) return g.color;
  const l = (g?.nombre || '').trim().slice(-1).toUpperCase();
  return l === 'D' ? PALETA_GRUPO[0] : l === 'E' ? PALETA_GRUPO[1] : PALETA_GRUPO[(l.charCodeAt(0) || 0) % PALETA_GRUPO.length];
}
export const letraGrupo = gid => (M.get('grupos', gid)?.nombre || '').trim().split(/\s+/).pop();
export const gTag = (a, si) => si ? `<span class="g-chip" style="--gc:${colorGrupo(a.grupo)}" title="${h(M.get('grupos', a.grupo)?.nombre)}">${h(letraGrupo(a.grupo))}</span>` : '';
export const verColores = cl => cl.grupos.length > 1 && !grupoSel[cl.id];
export const buscarSesion =(clase, fecha, franja) => M.all('sesiones', s => s.clase === clase && s.fecha === fecha && String(s.franja ?? '') === String(franja ?? ''))[0];
export const clasesDeAlumno = a => clasesCurso().filter(c => c.grupos.includes(a.grupo) && cursa(a, c));
export function statsAlumno(alId, claseId) {
  const st = { F: 0, R: 0, J: 0, '+': 0, '-': 0, T: 0, M: 0, sesiones: 0 };
  for (const s of M.all('sesiones', s => s.clase === claseId)) {
    if (!s.asis && !s.marcas) continue;
    st.sesiones++;
    const e = s.asis?.[alId]; if (e) st[e]++;
    for (const m of s.marcas?.[alId] || []) st[m]++;
  }
  return st;
}
export function resumenAsis(s, al) {
  if (!s?.asis) return '';
  const n = { F: 0, R: 0, J: 0 };
  for (const a of al) { const e = s.asis[a.id]; if (e) n[e]++; }
  const p = (k, s, pl) => `${k} ${k === 1 ? s : pl}`;
  return `${p(al.length - n.F - n.J, 'presente', 'presentes')} · ${p(n.F, 'falta', 'faltas')} · ${p(n.R, 'retraso', 'retrasos')}${n.J ? ` · ${p(n.J, 'justificada', 'justificadas')}` : ''}`;
}
export const tareasPara = (clase, fecha) => M.all('tareas', t => t.clase === clase && t.entrega === fecha);
// Próximo día (después de 'fecha') en que hay clase con este grupo, según el horario.
export function siguienteClase(clase, fecha) {
  const dias = new Set(M.all('horario', x => x.curso === cursoId && x.clase === clase).map(x => x.dia));
  if (!dias.size) return '';
  const d = M.deIso(fecha);
  for (let i = 1; i <= 21; i++) { const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); if (dias.has(M.DIAS[n.getDay()]) && !esNoLectivo(M.iso(n))) return M.iso(n); }
  return '';
}
// Días no lectivos: calendario escolar oficial de CyL + los añadidos a mano.
export const esNoLectivo = f => !!CAL.noLectivo(f);
export const grupoSel = {};
export const alumnosVista = cl => { const g = grupoSel[cl.id]; return g ? alumnosClase(cl).filter(a => a.grupo === g) : alumnosClase(cl); };
export const fmt = n => n == null ? '' : String(EV.r2(n)).replace('.', ',');
export const clsNota = n => n == null ? '' : !EV.aprueba(n) ? 'n-f' : n >= EV.escala().SB ? 'n-sb' : '';
