// Fase 6 · Seguimiento e histórico: programado frente a real, avisos por reglas y comparación entre cursos.
// Todo se calcula en el dispositivo con los datos del cuaderno; el histórico se guarda cifrado (colección «historico»).
import * as M from './model.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import * as COMP from './competencias.js';

let X;
export const UMBRAL_SESIONES = 3;     // aviso si vas 3 o más sesiones por detrás (o por delante) de lo programado
const UMBRAL_BAJADA = 1.5;            // aviso si la media de las dos últimas notas cae 1,5 puntos o más
const DIAS_CORREGIR = 7;              // una prueba sin corregir pasados 7 días

export function instalar(ctx) {
  X = ctx;
  return { VISTAS: { seguimiento: vSeguimiento }, SECCION: { seguimiento: 'hoy' }, ACCIONES, avisosHoy };
}

const hoy = () => M.iso(new Date());
const sumar = (f, d) => { const x = M.deIso(f); x.setDate(x.getDate() + d); return M.iso(x); };
const lunes = f => { const d = M.deIso(f); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return M.iso(d); };
export const semanaCurso = f => Math.floor((M.deIso(lunes(f)) - M.deIso(lunes(CAL.INICIO_LECTIVO))) / (7 * 864e5)) + 1;
const codDe = cl => M.get('materias', cl.materia)?.codigo || cl.materia;
const cursoAnterior = id => { const m = /^(\d{4})-(\d{2})$/.exec(id || ''); return m ? `${Number(m[1]) - 1}-${String(Number(m[2]) - 1).padStart(2, '0')}` : null; };
const evActual = (f = hoy()) => CAL.trimestreDe(f).n;

// ---------- 1. Programado frente a real ----------
// Línea base: las unidades de la programación en orden, con sus sesiones, desde el inicio de curso (sin exámenes).
export function marcha(cl, f = hoy()) {
  let P; try { P = CAL.planClase(cl, f); } catch (e) { return null; }
  if (!P?.uds?.length) return null;
  const lect = P.huecos.filter(h => !h.nl);
  // clases ya pasadas con algo anotado en el diario (sin exámenes); las no anotadas se cuentan aparte
  const pasados = lect.filter(h => h.fecha <= f && h.tipo !== 'examen' && h.tipo !== 'vacio');
  const sinAnotar = lect.filter(h => h.fecha <= f && h.tipo === 'vacio').length;
  const base = []; for (const u of P.uds) for (let k = 0; k < Math.max(1, P.est(u)); k++) base.push(u.n);
  const prevista = n => base[Math.min(Math.max(n - 1, 0), base.length - 1)];
  const hechas = new Set(P.hechas), act = P.actual, ultima = P.uds.filter(u => hechas.has(u.n)).at(-1)?.n ?? null;
  const dadas = P.uds.filter(u => hechas.has(u.n)).reduce((s, u) => s + Math.max(1, P.est(u)), 0) + (act != null ? Math.min(P.usadas[act] || 0, Math.max(1, P.est(P.uds.find(u => u.n === act) || {}))) : 0);
  const dif = pasados.length - dadas;     // > 0: vas por detrás
  // por semanas: unidad prevista frente a la anotada en el diario
  const ses = M.all('sesiones', s => s.clase === cl.id && s.unidad != null).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const semanas = []; let ultUd = null;
  for (let s = lunes(CAL.INICIO_LECTIVO); s <= f; s = sumar(s, 7)) {
    const fin = sumar(s, 6), nPas = pasados.filter(h => h.fecha <= fin).length;
    const enSem = ses.filter(x => x.fecha >= s && x.fecha <= fin);
    if (enSem.length) ultUd = enSem.at(-1).unidad;
    if (!lect.some(h => h.fecha >= s && h.fecha <= fin)) continue;   // semana sin clases (vacaciones)
    semanas.push({ lunes: s, n: semanaCurso(s), prevista: nPas ? prevista(nPas) : null, real: ultUd });
  }
  return { P, pasados: pasados.length, sinAnotar, dadas, dif, prevista: pasados.length ? prevista(pasados.length) : P.uds[0].n, actual: act, real: act ?? ultima, enCurso: act != null, semanas, avisos: P.avisos };
}

// ---------- 2. Avisos por reglas ----------
function avisosClase(cl, f = hoy()) {
  const out = [], nom = cl.corto || cl.nombre, href = `clase/${encodeURIComponent(cl.id)}`;
  const m = marcha(cl, f);
  if (m) {
    if (m.dif >= UMBRAL_SESIONES) out.push({ g: m.dif >= 2 * UMBRAL_SESIONES ? 'ko' : 'warn', area: 'Programación', t: `${nom}: vas ${m.dif} sesiones por detrás de la programación (hoy tocaría la UD ${m.prevista}; ${m.enCurso ? `estás en la ${m.real}` : m.real != null ? `última dada: UD ${m.real}` : "aún sin unidades marcadas"}).`, href: 'curso' });
    else if (m.dif <= -UMBRAL_SESIONES) out.push({ g: 'info', area: 'Programación', t: `${nom}: vas ${-m.dif} sesiones por delante de la programación. Margen para repaso, SA o salidas.`, href: 'curso' });
    for (const a of m.avisos.filter(a => a.g === 'ko')) out.push({ g: 'ko', area: 'Programación', t: `${nom}: ${a.t}`, href: 'curso' });
  }
  const al = X.alumnosClase(cl).filter(a => !a.noAcude), ev = evActual(f);   // quien no acude no genera avisos
  // pruebas sin corregir
  for (const p of EV.pruebasDe(cl.id)) {
    if (!p.fecha || p.fecha > sumar(f, -DIAS_CORREGIR) || !al.length) continue;
    const n = al.filter(a => EV.calif(p.id, a.id)).length;
    if (n < al.length / 2) out.push({ g: 'warn', area: 'Evaluación', t: `${nom}: «${p.nombre}» (${X.fechaCorta(p.fecha)}) tiene ${n} de ${al.length} notas puestas.`, href });
  }
  // criterios sin evaluar en el curso (desde el 2.º trimestre)
  const cur = CU.curriculoDe(cl.materia);
  if (cur?.criterios?.length && ev >= 2) {
    const evaluados = new Set(EV.pruebasDe(cl.id).filter(p => al.some(a => EV.calif(p.id, a.id))).flatMap(p => COMP.criteriosDe(p)));
    const sin = cur.criterios.filter(c => !evaluados.has(c.id));
    if (sin.length) out.push({ g: ev === 3 ? 'warn' : 'info', area: 'Evaluación', t: `${nom}: ${sin.length} ${sin.length === 1 ? 'criterio' : 'criterios'} sin evaluar todavía (${sin.map(c => c.id).join(', ')}).`, href });
  }
  // alumnado: bajada de notas, suspenso en la evaluación y faltas en mis clases
  const pruebas = EV.pruebasDe(cl.id).filter(p => p.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const baja = [], susp = [], faltas = [];
  for (const a of al) {
    const vs = pruebas.map(p => { const c = EV.calif(p.id, a.id); return c ? EV.valor(c) : null; }).filter(v => v != null && !isNaN(v));
    if (vs.length >= 4) { const ult = vs.slice(-2), ant = vs.slice(0, -2); const d = ant.reduce((s, v) => s + v, 0) / ant.length - (ult[0] + ult[1]) / 2; if (d >= UMBRAL_BAJADA) baja.push({ a, d }); }
    const n = EV.notaEval(cl.id, ev, a.id).nota; if (n != null && n < 5) susp.push(a);
    const st = X.statsAlumno(a.id, cl.id); if (st.sesiones >= 5 && (st.sesiones - st.F) / st.sesiones < 0.85) faltas.push({ a, st });
  }
  const noms = xs => xs.map(x => X.h(X.nombreAl(x.a || x))).join(', ');
  if (baja.length) out.push({ g: 'warn', area: 'Alumnado', t: `${nom}: notas bajando en ${baja.length} ${baja.length === 1 ? 'alumno' : 'alumnos'}: ${noms(baja)}.`, href, html: true });
  if (susp.length) out.push({ g: susp.length > al.length / 3 ? 'warn' : 'info', area: 'Alumnado', t: `${nom}: ${susp.length} de ${al.length} suspenderían ahora la ${ev}.ª evaluación: ${noms(susp)}.`, href, html: true });
  if (faltas.length) out.push({ g: 'warn', area: 'Alumnado', t: `${nom}: asistencia bajo el 85 % en mis clases: ${noms(faltas)}.`, href, html: true });
  return out;
}

function avisosTutoria(f = hoy()) {
  const out = [], g = X.gruposCurso().find(g => g.tutoria); if (!g) return out;
  const ids = new Set(X.alumnosDe(g.id).map(a => a.id));
  const seg = M.all('tut_contactos', c => ids.has(c.alumno) && c.seguimiento && !c.segHecho && c.seguimiento <= f);
  if (seg.length) out.push({ g: 'warn', area: 'Tutoría', t: `${seg.length} ${seg.length === 1 ? 'seguimiento pendiente' : 'seguimientos pendientes'} con familias (desde el ${X.fechaCorta(seg.map(c => c.seguimiento).sort()[0])}).`, href: 'tutoria' });
  const ag = M.all('tut_agenda', x => x.grupo === g.id && !x.hecho && x.fecha < f);
  if (ag.length) out.push({ g: 'info', area: 'Tutoría', t: `${ag.length} ${ag.length === 1 ? 'actuación' : 'actuaciones'} del PAT con fecha pasada sin marcar como hecha.`, href: 'tutoria' });
  return out;
}

export function todosAvisos(f = hoy()) {
  const xs = [...X.clasesCurso().filter(c => !c.tutoriaLectiva).flatMap(cl => { try { return avisosClase(cl, f); } catch (e) { return []; } }), ...avisosTutoria(f)];
  const orden = { ko: 0, warn: 1, info: 2 };
  return xs.sort((a, b) => orden[a.g] - orden[b.g]);
}

// ---------- 3. Histórico ----------
// Cada semana se guarda por materia la unidad en curso; al acabar cada evaluación, la media y el % de aprobados.
export function registrar(f = hoy()) {
  const c = X.cursoId(); if (!c) return;
  let cambios = false;
  const sem = semanaCurso(f);
  for (const cl of X.clasesCurso().filter(c => !c.tutoriaLectiva)) {
    const m = marcha(cl, f); if (!m) continue;
    const id = `sem|${codDe(cl)}|${cl.id}|${c}|${sem}`, prev = M.get('historico', id);
    const r = { id, tipo: 'semana', materia: codDe(cl), clase: cl.nombre, curso: c, sem, ud: m.real, dadas: m.dadas, pasados: m.pasados };
    if (!prev || prev.ud !== r.ud || prev.dadas !== r.dadas) { M.put('historico', r, { silencioso: true }); cambios = true; }
    for (const t of CAL.TRIM.filter(t => t.fin < f)) {
      const rid = `res|${codDe(cl)}|${cl.id}|${c}|${t.n}`; if (Number.isFinite(M.get('historico', rid)?.media)) continue;   // se rehace si quedó mal guardado
      const ns = X.alumnosClase(cl).map(a => EV.notaEval(cl.id, t.n, a.id).nota).filter(n => n != null);
      if (!ns.length) continue;
      M.put('historico', { id: rid, tipo: 'resultados', materia: codDe(cl), clase: cl.nombre, curso: c, ev: t.n, n: ns.length, media: ns.reduce((s, n) => s + n, 0) / ns.length, aprobados: ns.filter(n => n >= 5).length }, { silencioso: true });
      cambios = true;
    }
  }
  if (cambios) M.tocar();
}
const histDe = (tipo, cod, curso) => M.all('historico', h => h.tipo === tipo && h.materia === cod && h.curso === curso);
function comparacion(cl, f = hoy()) {
  const ant = cursoAnterior(X.cursoId()), cod = codDe(cl), sem = semanaCurso(f);
  const s = histDe('semana', cod, ant).filter(h => h.sem === sem)[0];
  const res = histDe('resultados', cod, ant).sort((a, b) => a.ev - b.ev);
  return { ant, s, res };
}

// ---------- vista ----------
let claseSeg = '';
const GR = { ko: '⛔', warn: '⚠️', info: 'ℹ️' };
function vSeguimiento() {
  const f = hoy();
  try { registrar(f); } catch (e) { /* el histórico no debe impedir ver el panel */ }
  const avisos = todosAvisos(f), cls = X.clasesCurso().filter(c => !c.tutoriaLectiva);
  const areas = [...new Set(avisos.map(a => a.area))];
  const lista = avisos.length ? areas.map(ar => `<h3>${ar}</h3><ul class="lista avisos-seg">${avisos.filter(a => a.area === ar).map(a => `<li class="seg-${a.g}"><span>${GR[a.g]}</span><span class="nom small">${a.html ? a.t : X.h(a.t)}</span>${a.href ? `<button class="btn mini sec no-imprimir" data-href="${a.href}">Ver</button>` : ''}</li>`).join('')}</ul>`).join('') : '<div class="vacio">✅ Nada que vigilar ahora mismo.</div>';
  const sel = cls.find(c => c.id === claseSeg) || cls[0];
  const filtro = `<div class="tabs mini no-imprimir">${cls.map(c => `<button class="${sel?.id === c.id ? 'on' : ''}" data-act="segClase" data-c="${c.id}">${X.h(c.corto || c.nombre)}</button>`).join('')}</div>`;
  let det = '';
  if (sel) {
    const m = marcha(sel, f), cmp = comparacion(sel, f);
    det = m ? `<div class="card"><h2>📈 Programado frente a real · ${X.h(sel.nombre)}</h2>
      <div class="rejilla kpis"><div><b>${m.pasados}</b><span>sesiones de clase hasta hoy</span></div><div><b>${m.dadas}</b><span>sesiones de programación cubiertas</span></div>
        <div class="${m.dif >= UMBRAL_SESIONES ? 'n-f' : ''}"><b>${m.dif > 0 ? '−' + m.dif : m.dif < 0 ? '+' + -m.dif : '0'}</b><span>${m.dif > 0 ? 'sesiones de retraso' : m.dif < 0 ? 'sesiones de adelanto' : 'al día'}</span></div>
        <div><b>UD ${m.real ?? "—"}</b><span>${m.enCurso ? "en curso" : "última dada"} · tocaría la UD ${m.prevista}</span></div></div>
      ${m.sinAnotar ? `<p class="small">📝 ${m.sinAnotar} ${m.sinAnotar === 1 ? "clase pasada sin anotar" : "clases pasadas sin anotar"} en el diario: no cuentan en el cálculo.</p>` : ""}
      ${cmp.s ? `<p class="small">🕰️ El curso pasado (${cmp.ant}), en la semana ${cmp.s.sem}, ibas por la <b>UD ${cmp.s.ud ?? '—'}</b>; este año vas por la <b>UD ${m.real ?? "—"}</b>.</p>` : ''}
      <details><summary><b>Semana a semana</b></summary><div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Semana</th><th>Lunes</th><th>UD prevista</th><th>UD real</th><th></th></tr></thead><tbody>
        ${m.semanas.map(s => { const d = s.real != null && s.prevista != null ? m.P.idx.get(s.real) - m.P.idx.get(s.prevista) : null;
          return `<tr><td>${s.n}</td><td>${X.fechaCorta(s.lunes)}</td><td>${s.prevista ?? ''}</td><td>${s.real ?? ''}</td><td>${d == null ? '' : d < 0 ? `<span class="n-f">▼ ${-d} UD</span>` : d > 0 ? `▲ ${d} UD` : '='}</td></tr>`; }).join('')}
      </tbody></table></div></details>
      <p class="muted small">Prevista: la programación en orden con sus sesiones desde el ${X.fechaCorta(CAL.INICIO_LECTIVO)}, sin contar exámenes ni días no lectivos. Real: lo anotado en el diario. Aviso a partir de ${UMBRAL_SESIONES} sesiones de diferencia.</p></div>` : `<div class="card"><p class="muted">Sin programación cargada para ${X.h(sel.nombre)}.</p></div>`;
    const resAct = CAL.TRIM.map(t => ({ t, h: M.get('historico', `res|${codDe(sel)}|${sel.id}|${X.cursoId()}|${t.n}`) }));
    det += `<div class="card"><h2>🕰️ Histórico y comparación con el curso pasado</h2>
      <table class="tabla"><thead><tr><th>Evaluación</th><th>Media ${X.cursoId()}</th><th>% aprobados</th><th>Media ${cmp.ant}</th><th>% aprobados</th></tr></thead><tbody>
      ${resAct.map(({ t, h }) => { const a = cmp.res.find(r => r.ev === t.n);
        return `<tr><td>${t.n}.ª</td><td class="${X.clsNota(h?.media)}">${h ? X.fmt(h.media) : ''}</td><td>${h ? Math.round(100 * h.aprobados / h.n) + ' %' : ''}</td><td class="${X.clsNota(a?.media)}">${a ? X.fmt(a.media) : ''}</td><td>${a ? Math.round(100 * a.aprobados / a.n) + ' %' : ''}</td></tr>`; }).join('')}
      </tbody></table>
      <p class="muted small">${cmp.res.length || cmp.s ? '' : `Aún no hay datos de ${cmp.ant}: la comparación empieza el próximo curso. `}Cada semana guardo la unidad en curso de cada materia y, al acabar cada evaluación, su media y el % de aprobados.</p></div>`;
  }
  const nG = k => avisos.filter(a => a.g === k).length;
  return X.cabecera('📈 Seguimiento', '', '#hoy') + `
    <div class="card"><div class="fila"><h2>🔔 Avisos (${avisos.length})</h2><span class="small">${nG('ko') ? `<span class="chip alerta">⛔ ${nG('ko')}</span> ` : ''}${nG('warn') ? `<span class="chip">⚠️ ${nG('warn')}</span> ` : ''}${nG('info') ? `<span class="chip">ℹ️ ${nG('info')}</span>` : ''}</span></div>${lista}
      <p class="muted small">Reglas: retraso o adelanto de ${UMBRAL_SESIONES}+ sesiones, pruebas sin corregir tras ${DIAS_CORREGIR} días, criterios sin evaluar (desde el 2.º trimestre), notas que bajan ${String(UMBRAL_BAJADA).replace('.', ',')} puntos, suspensos en la evaluación en curso, asistencia bajo el 85 % y seguimientos de tutoría vencidos.</p></div>
    ${filtro}${det}`;
}

const ACCIONES = { segClase({ c }) { claseSeg = c; X.pintar(); } };

// Resumen para la pantalla Hoy
export function avisosHoy(f) {
  if (f !== hoy()) return '';
  let xs; try { registrar(f); xs = todosAvisos(f).filter(a => a.g !== 'info'); } catch (e) { return ''; }
  if (!xs.length) return '';
  const ko = xs.filter(a => a.g === 'ko').length;
  return `<div class="aviso ${ko ? 'ko' : ''}"><span>📈 ${xs.length} ${xs.length === 1 ? 'aviso' : 'avisos'} de seguimiento${ko ? ` (${ko} importantes)` : ''}: ${X.h(xs[0].t.replace(/<[^>]+>/g, ''))}${xs.length > 1 ? '…' : ''}</span><button class="btn mini sec" data-href="seguimiento">Ver</button></div>`;
}
