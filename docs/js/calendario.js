// ======================================================================
// Calendario de todo el curso: lo trabajado (diario), lo programado
// (unidades pendientes repartidas en las clases que quedan) y los desfases.
// ======================================================================
import * as M from './model.js';
import * as CU from './curriculo.js';

let X;
let claseCal = '';      // '' = todas

// Calendario escolar oficial de Castilla y León 2026-27: ORDEN EDU/478/2026 (BOCYL 28/05/2026),
// fiestas laborales 2027 (Decreto 7/2026) y fiesta local de Valladolid (San Pedro Regalado, 13 de mayo).
// Es el de por defecto del curso 2026-27. Cada curso puede guardar el suyo (curso.calendario, en Ajustes).
export const CAL_2026 = {
  fuente: 'Orden EDU/478/2026 y fiesta local de Valladolid',
  inicio: '2026-09-15', fin: { ESO: '2027-06-24', BACH1: '2027-06-17', BACH2: '2027-05-21' },
  trim: [{ n: 1, ini: '2026-09-15', fin: '2026-12-22' }, { n: 2, ini: '2027-01-11', fin: '2027-03-19' }, { n: 3, ini: '2027-03-31', fin: '2027-06-24' }],
  noLectivos: [
    ['2026-10-12', 'Fiesta Nacional'], ['2026-10-30', 'Día del Docente'], ['2026-11-02', 'Todos los Santos (traslado)'],
    ['2026-12-07', 'Festivo escolar'], ['2026-12-08', 'Inmaculada'],
    ['2026-12-23', 'Navidad', '2027-01-10'], ['2027-02-08', 'Carnaval', '2027-02-09'], ['2027-03-20', 'Semana Santa', '2027-03-30'],
    ['2027-04-23', 'Día de Castilla y León'], ['2027-05-13', 'San Pedro Regalado (fiesta local de Valladolid)']
  ]
};
// Valores en uso: cambian con fijarCalendario al cambiar de curso (los demás módulos los leen en vivo)
export let NO_LECTIVOS = CAL_2026.noLectivos;
export let INICIO_LECTIVO = CAL_2026.inicio;
export let FIN_LECTIVO = CAL_2026.fin;
export let TRIM = CAL_2026.trim;
export let PROVISIONAL = false;
let FUENTE = CAL_2026.fuente;

// Suma años a una fecha aaaa-mm-dd
const masAnios = (f, n) => `${Number(f.slice(0, 4)) + n}${f.slice(4)}`;
// Borrador para un curso sin calendario propio: el de 2026-27 movido de año, sin las fiestas que cambian
function estimado(anio) {
  const n = anio - 2026, F = f => masAnios(f, n);
  return { fuente: 'estimado a partir de 2026-27 (sin confirmar)', provisional: true, inicio: F(CAL_2026.inicio),
    fin: Object.fromEntries(Object.entries(CAL_2026.fin).map(([k, v]) => [k, F(v)])),
    trim: CAL_2026.trim.map(t => ({ n: t.n, ini: F(t.ini), fin: F(t.fin) })),
    noLectivos: CAL_2026.noLectivos.filter(x => !/Semana Santa|Carnaval|traslado|Festivo escolar|Docente/.test(x[1])).map(([a, b, c]) => c ? [F(a), b, F(c)] : [F(a), b]) };
}
// Calendario de un curso: el guardado, el oficial de 2026-27 o uno estimado
export function calendarioDe(c) {
  if (c?.calendario) return c.calendario;
  const anio = Number(String(c?.id || '2026').slice(0, 4)) || 2026;
  return anio === 2026 ? CAL_2026 : estimado(anio);
}
export function fijarCalendario(c) {
  const k = calendarioDe(c);
  NO_LECTIVOS = k.noLectivos || []; INICIO_LECTIVO = k.inicio; FIN_LECTIVO = k.fin; TRIM = k.trim;
  PROVISIONAL = !!k.provisional; FUENTE = k.fuente || '';
}
// Fecha fija de una unidad de cierre (pensada para 2026-27), llevada al curso en uso
const desdeCurso = f => f && masAnios(f, Number(INICIO_LECTIVO.slice(0, 4)) - 2026);
// Trimestre de una fecha; en vacaciones, el que acaba de terminar
export const trimestreDe = f => TRIM.find(t => f >= t.ini && f <= t.fin) || [...TRIM].reverse().find(t => t.fin < f) || TRIM[0];
const EXAMEN_CADA = { GEH: 1, HMC: 2, HART: 2 };
// Ajustes del profesor a la programación (sesiones) y unidades de cierre con fecha propia: repaso y desconexión
const FINALES = { HART: { 11: { sesiones: 7 }, 16: { sesiones: 4 }, 17: { sesiones: 5 }, 18: { sesiones: 5 }, 19: { sesiones: 5 }, 20: { sesiones: 2, desde: '2027-05-17', titulo: 'Las mujeres en la Historia del Arte' }, 21: { resto: true } } };

export function instalar(ctx) {
  X = ctx;
  return { VISTAS: { curso: vCurso }, SECCION: { curso: 'informes' }, ACCIONES: { calClase({ c }) { claseCal = c || ''; X.pintar(); }, editarCalendario, calendarioPdf } };
}

const sumar = (f, d) => { const x = M.deIso(f); x.setDate(x.getDate() + d); return M.iso(x); };
function noLectivos() {
  const s = new Map();
  for (const [ini, nom, fin] of NO_LECTIVOS) for (let f = ini; f <= (fin || ini); f = sumar(f, 1)) s.set(f, nom);
  for (const c of M.all('calendario', c => c.tipo === 'festivo')) s.set(c.fecha, c.nombre || 'No lectivo');
  return s;
}
const finDe = cl => { const t = cl.nombre + ' ' + (M.get('materias', cl.materia)?.codigo || '');
  return /2º\s*Bach|HART/i.test(t) ? FIN_LECTIVO.BACH2 : /Bach|HMC/i.test(t) ? FIN_LECTIVO.BACH1 : FIN_LECTIVO.ESO; };
// Nombre del día no lectivo (oficial o añadido en el calendario) o null
export const noLectivo = f => noLectivos().get(f) || null;
const trimDe = f => (TRIM.find(t => f <= t.fin) || TRIM[2]).n;
const colorUd = (i) => `hsl(${(i * 47 + 200) % 360} 62% 52%)`;

// Plan completo de una clase: una entrada por hueco del horario
export function planClase(cl, hoy) {
  const nl = noLectivos(), ini = INICIO_LECTIVO, fin = finDe(cl);
  const fr = M.all('horario', x => x.curso === X.cursoId() && x.clase === cl.id);
  const huecos = [];
  for (let f = ini; f <= fin; f = sumar(f, 1)) {
    const dia = M.DIAS[M.deIso(f).getDay()];
    for (const x of fr.filter(x => x.dia === dia).sort((a, b) => a.franja - b.franja)) huecos.push({ fecha: f, franja: x.franja, nl: nl.get(f) || null });
  }
  const cur = CU.curriculoDe(cl.materia), cod = M.get('materias', cl.materia)?.codigo;
  const uds = [...(cur?.unidades || [])].sort((a, b) => a.n - b.n);
  const idx = new Map(uds.map((u, i) => [u.n, i]));
  const ses = M.all('sesiones', s => s.clase === cl.id);
  const pruebas = M.all('pruebas', p => p.clase === cl.id && p.tipo === 'examen' && p.fecha);
  const lect = huecos.filter(h => !h.nl);
  // 1) pasado: lo anotado
  for (const hu of lect) {
    if (hu.fecha > hoy) continue;
    const s = ses.find(s => s.fecha === hu.fecha && String(s.franja) === String(hu.franja));
    hu.tipo = !s ? 'vacio' : /^📝/.test(s.hecho || '') ? 'examen' : /^🗳️/.test(s.hecho || '') ? 'sa' : /^🗺️/.test(s.hecho || '') ? 'prueba' : s.unidad != null ? 'ud' : 'nota';
    hu.ud = s?.unidad ?? null; hu.txt = (s?.hecho || '').split('\n')[0]; hu.sim = !!s?.sim; hu.hecho = true;
  }
  // 2) futuro: exámenes ya fijados y unidades pendientes
  const fut = lect.filter(h => h.fecha > hoy);
  for (const p of pruebas.filter(p => p.fecha > hoy)) { const hu = fut.find(h => h.fecha === p.fecha && !h.tipo); if (hu) Object.assign(hu, { tipo: 'examen', txt: `📝 ${p.nombre}`, fijo: true }); }
  const av = CU.avanceDe(cl.id), hechas = new Set(av.hechas || []);
  const usadas = CU.sesionesPorUnidad(cl.id);
  // sesiones previstas por unidad: las de la programación o, si no las hay, las clases del trimestre repartidas
  const porTrim = t => lect.filter(h => trimDe(h.fecha) === t).length;
  const est = u => u.sesiones || Math.max(2, Math.floor(porTrim(u.trimestre || 1) * 0.85 / Math.max(1, uds.filter(x => (x.trimestre || 1) === (u.trimestre || 1)).length)));
  // una unidad anterior a la que está en curso y ya trabajada en el diario cuenta como dada
  const iAct = av.actual != null ? idx.get(av.actual) : null;
  for (const u of uds) if (iAct != null && idx.get(u.n) < iAct && usadas[u.n]) hechas.add(u.n);
  const todas = uds.filter(u => !hechas.has(u.n)).map(u => { const f = FINALES[cod]?.[u.n] || {}; return { ...u, ...f, ...(f.desde ? { desde: desdeCurso(f.desde) } : {}) }; })
    .sort((a, b) => (a.n === av.actual ? -1 : b.n === av.actual ? 1 : a.n - b.n));
  const finales = todas.filter(u => u.desde || u.resto), pend = todas.filter(u => !u.desde && !u.resto);
  const limite = finales.reduce((m, u) => u.desde && u.desde < m ? u.desde : m, '9');
  const cada = EXAMEN_CADA[cod] || 2;
  const libresTodas = fut.filter(h => !h.tipo);
  let libres = libresTodas.filter(h => h.fecha < limite), p = 0, desdeEx = 0, fijoUsado = false;
  const proy = {};   // n → {ini, fin, sesiones}
  for (const u of pend) {
    const faltan = Math.max(1, est(u) - (u.n === av.actual ? (usadas[u.n] || 0) : 0));
    for (let k = 0; k < faltan && p < libres.length; k++, p++) {
      Object.assign(libres[p], { tipo: 'ud', ud: u.n, txt: `UD ${u.n}. ${u.titulo || ''}`, prev: true });
      (proy[u.n] ||= { ini: libres[p].fecha, sesiones: 0 }).fin = libres[p].fecha; proy[u.n].sesiones++;
    }
    if (p >= libres.length) { (proy[u.n] ||= { sesiones: 0 }).noCabe = true; continue; }
    desdeEx++;
    if (desdeEx >= cada || u === pend.at(-1)) {
      // si ya hay un examen fijado antes de la siguiente unidad, ese es el de este bloque
      const fijo = !fijoUsado && fut.find(h => h.fijo && h.fecha >= (proy[u.n]?.fin || hoy));
      if (fijo && fijo.fecha <= (libres[p]?.fecha || '9')) { fijoUsado = true; }
      else if (p < libres.length) { Object.assign(libres[p], { tipo: 'examen', txt: `📝 Examen (previsto)`, prev: true }); p++; }
      desdeEx = 0;
    }
  }
  for (; p < libres.length; p++) Object.assign(libres[p], { tipo: 'libre', prev: true });
  // unidades de cierre con fecha propia (p. ej., Arte: mujeres tras el 17 de mayo y el resto, repaso PAU)
  let desdeF = limite;
  for (const u of finales) {
    const huecosU = libresTodas.filter(h => !h.tipo && h.fecha >= (u.desde || desdeF));
    const toma = u.resto ? huecosU : huecosU.slice(0, est(u));
    for (const h of toma) { Object.assign(h, { tipo: 'ud', ud: u.n, txt: `UD ${u.n}. ${u.titulo || ''}`, prev: true }); (proy[u.n] ||= { ini: h.fecha, sesiones: 0 }).fin = h.fecha; proy[u.n].sesiones++; }
    if (!toma.length) (proy[u.n] ||= { sesiones: 0 }).noCabe = true; else desdeF = sumar(proy[u.n].fin, 0);
  }
  for (const h of libresTodas) if (!h.tipo) Object.assign(h, { tipo: 'libre', prev: true });
  libres = libresTodas;
  // 3) desfases por unidad y por trimestre
  const avisos = [];
  for (const u of pend.concat(finales.filter(u => proy[u.n]?.noCabe))) {
    const pr = proy[u.n], t = u.trimestre || 1, finT = TRIM[t - 1]?.fin;
    if (pr?.noCabe) avisos.push({ g: 'ko', t: `UD ${u.n} no cabe antes del final de curso (${X.fechaCorta(fin)}).` });
    else if (pr && finT && pr.fin > finT) {
      const tarde = lect.filter(h => h.fecha > finT && h.fecha <= pr.fin).length;
      avisos.push({ g: 'warn', t: `UD ${u.n} (programada en el ${t}.º trimestre) acabaría el ${X.fechaCorta(pr.fin)}: ${tarde} sesiones tarde.` });
    }
  }
  const sobran = libres.filter(h => h.tipo === 'libre').length;
  const propuestas = [];
  const retrasos = avisos.filter(a => a.g !== 'ok').length;
  if (retrasos) {
    const largas = pend.filter(u => est(u) >= 6).sort((a, b) => est(b) - est(a)).slice(0, 2);
    if (largas.length) propuestas.push(`Recortar 1-2 sesiones en ${largas.map(u => `UD ${u.n} (${est(u)} ses.)`).join(' y ')}.`);
    propuestas.push(`Juntar dos unidades en un mismo examen (gana 1 sesión por examen).`);
    propuestas.push(`Trabajar una unidad como proyecto o SA en casa, con puesta en común en clase.`);
  }
  if (sobran > 3) propuestas.push(`Quedan ${sobran} sesiones libres al final: margen para repaso, SA, salida o recuperaciones.`);
  const estV = u => { const f = FINALES[cod]?.[u.n]; return f?.resto ? (proy[u.n]?.sesiones || 0) : est({ ...u, ...(f || {}) }); };
  const udsV = uds.map(u => ({ ...u, ...(FINALES[cod]?.[u.n]?.titulo ? { titulo: FINALES[cod][u.n].titulo } : {}) }));
  return { huecos, uds: udsV, idx, proy, avisos, propuestas, sobran, fin, hechas, actual: av.actual, est: estV, usadas };
}

// ---------------- vista ----------------
function vCurso() {
  if (!X.curso()) return X.cabecera('🗓️ Calendario del curso', '', '#horario');
  const hoy = M.iso(new Date()), ini = INICIO_LECTIVO;
  const clases = X.clasesCurso().filter(c => !claseCal || c.id === claseCal);
  // semanas (lunes) de inicio a final
  const lunes = f => { const d = M.deIso(f), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return M.iso(d); };
  const semanas = []; for (let s = lunes(ini); s <= TRIM[2].fin; s = sumar(s, 7)) semanas.push(s);
  const nl = noLectivos();
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  // cabecera de meses
  const meses = []; semanas.forEach(s => { const m = M.deIso(sumar(s, 2)).getMonth(); if (!meses.length || meses.at(-1).m !== m) meses.push({ m, n: 1 }); else meses.at(-1).n++; });
  const cabMes = `<tr><th class="cal-cl"></th>${meses.map(x => `<th colspan="${x.n}" class="cal-mes">${MES[x.m]}</th>`).join('')}</tr>`;
  const cabTri = `<tr><th class="cal-cl"></th>${semanas.map(s => `<th class="cal-tri t${trimDe(s)} ${s <= hoy && hoy < sumar(s, 7) ? 'hoy' : ''}" title="Semana del ${X.fechaCorta(s)}">${M.deIso(s).getDate()}</th>`).join('')}</tr>`;
  const planes = clases.map(cl => ({ cl, P: planClase(cl, hoy) }));
  const filas = planes.map(({ cl, P }) => {
    const celdas = semanas.map(s => {
      const hs = P.huecos.filter(h => h.fecha >= s && h.fecha < sumar(s, 7));
      const fuera = s > P.fin;
      const cuadros = hs.map(hu => {
        if (hu.nl) return `<i class="q nl" title="${X.fechaCorta(hu.fecha)} · ${X.h(hu.nl)}"></i>`;
        const col = hu.ud != null && P.idx.has(hu.ud) ? colorUd(P.idx.get(hu.ud)) : '';
        const cls = `q ${hu.tipo || ''} ${hu.prev ? 'prev' : ''} ${hu.sim ? 'sim' : ''}`;
        return `<i class="${cls}" style="${col && (hu.tipo === 'ud') ? `--c:${col}` : ''}" title="${X.fechaCorta(hu.fecha)}${hu.prev ? ' (previsto)' : ''} · ${X.h(hu.txt || (hu.tipo === 'vacio' ? 'sin anotar' : hu.tipo === 'libre' ? 'libre' : ''))}"></i>`;
      }).join('');
      return `<td class="${s <= hoy && hoy < sumar(s, 7) ? 'hoy' : ''} ${fuera ? 'fuera' : ''}">${cuadros}</td>`;
    }).join('');
    return `<tr><th class="cal-cl"><span class="punto" style="background:${X.colorClase(cl)}"></span>${X.h(cl.corto || cl.nombre)}</th>${celdas}</tr>`;
  }).join('');
  const leyenda = `<div class="cal-ley small"><span><i class="q ud" style="--c:hsl(200 62% 52%)"></i> unidad (cada color, una UD)</span><span><i class="q ud prev" style="--c:hsl(200 62% 52%)"></i> previsto</span>
    <span><i class="q examen"></i> examen</span><span><i class="q examen prev"></i> examen previsto</span><span><i class="q prueba"></i> prueba de mapa</span><span><i class="q sa"></i> situación de aprendizaje</span>
    <span><i class="q vacio"></i> sin anotar</span><span><i class="q libre prev"></i> libre</span><span><i class="q nl"></i> no lectivo</span></div>`;
  const detalle = planes.map(({ cl, P }) => `<div class="card cal-det"><h2><span class="punto" style="background:${X.colorClase(cl)}"></span>${X.h(cl.nombre)}</h2>
    ${P.uds.length ? `<table class="tabla"><thead><tr><th></th><th class="izq">Unidad</th><th>Trim.</th><th>Previstas</th><th>Usadas</th><th class="izq">Fechas</th><th>Estado</th></tr></thead><tbody>
    ${P.uds.map((u, i) => { const pr = P.proy[u.n], hecha = P.hechas.has(u.n), act = P.actual === u.n;
      const ses = P.huecos.filter(h => h.hecho && h.ud === u.n && h.tipo === 'ud').map(h => h.fecha);
      const fechas = hecha ? (ses.length ? `${X.fechaCorta(ses[0])} – ${X.fechaCorta(ses.at(-1))}` : '') : pr ? (pr.noCabe ? '<span class="n-f">no cabe</span>' : `${act && ses.length ? X.fechaCorta(ses[0]) : X.fechaCorta(pr.ini)} – ${X.fechaCorta(pr.fin)}`) : '';
      const tarde = !hecha && pr && !pr.noCabe && pr.fin > (TRIM[(u.trimestre || 1) - 1]?.fin || '9');
      return `<tr><td><i class="q ud" style="--c:${colorUd(i)}"></i></td><td class="izq">UD ${u.n}. ${X.h(u.titulo || '')}</td><td>${u.trimestre || ''}.º</td><td>${P.est(u)}${u.sesiones ? '' : '<span class="muted" title="Estimadas: la programación no da sesiones">*</span>'}</td><td>${P.usadas[u.n] || ''}</td>
        <td class="izq small">${fechas}</td><td>${hecha ? '<span class="chip est-j">✓ dada</span>' : act ? '<span class="chip tutor">▶ en curso</span>' : tarde || pr?.noCabe ? '<span class="chip alerta">⚠ desfase</span>' : '<span class="chip">programada</span>'}</td></tr>`; }).join('')}
    </tbody></table>` : '<p class="muted small">Sin programación cargada (Ajustes › Programaciones).</p>'}
    ${P.avisos.length ? `<div class="aviso"><span>${P.avisos.map(a => '⚠️ ' + X.h(a.t)).join('<br>')}</span></div>` : '<p class="small">✅ Al ritmo actual, la programación cabe en cada trimestre.</p>'}
    ${P.propuestas.length ? `<p class="small"><b>Posibles cambios:</b></p><ul class="small">${P.propuestas.map(t => `<li>${X.h(t)}</li>`).join('')}</ul>` : ''}</div>`).join('');
  const filtro = `<div class="tabs mini no-imprimir">${[['', 'Todas'], ...X.clasesCurso().map(c => [c.id, c.corto || c.nombre])].map(([id, t]) => `<button class="${claseCal === id ? 'on' : ''}" data-act="calClase" data-c="${id}">${X.h(t)}</button>`).join('')}</div>`;
  return X.cabecera('📊 Informes · calendario del curso') + (X.tabsInf?.('cal') || '') + filtro + `
    <div class="card"><div class="cal-marco"><table class="cal"><thead>${cabMes}${cabTri}</thead><tbody>${filas}</tbody></table></div>${leyenda}
      <p class="muted small">Hasta hoy: lo anotado en el diario (incluida la simulación). Desde mañana: las unidades pendientes en el orden de la programación, con las sesiones que indica (* = estimadas) y un examen cada ${Object.entries(EXAMEN_CADA).map(([k, v]) => `${v} UD en ${k}`).join(', ')}.
      Trimestres hasta ${TRIM.map(t => X.fechaCorta(t.fin)).join(' · ')}. Clases del ${X.fechaCorta(INICIO_LECTIVO)} al ${X.fechaCorta(FIN_LECTIVO.ESO)} (1.º Bach ${X.fechaCorta(FIN_LECTIVO.BACH1)}, 2.º Bach ${X.fechaCorta(FIN_LECTIVO.BACH2)}). ${PROVISIONAL ? '<b>⚠️ Calendario provisional: revísalo en Ajustes.</b> ' : ''}No lectivos (${X.h(FUENTE)}): ${NO_LECTIVOS.map(x => x[1] + ' ' + X.fechaCorta(x[0]) + (x[2] ? '–' + X.fechaCorta(x[2]) : '')).join(', ')}.</p></div>
    ${detalle}`;
}

// ---------------- Ajustes: calendario escolar del curso ----------------
const dmy = f => f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '';
// Acepta 12/10/2026 o 2026-10-12
const leerF = t => { const f = leerF0(t); return f && M.iso(M.deIso(f)) === f ? f : null; };   // descarta 31/02
const leerF0 = t => {
  t = String(t || '').trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};
const lineaNL = ([a, n, b]) => `${dmy(a)}${b ? ' - ' + dmy(b) : ''} | ${n}`;
// Línea «12/10/2026 | Fiesta» o «23/12/2026 - 10/01/2027 | Navidad» → [ini, nombre, fin?] o null
export function leerLineaNL(l) {
  const [fs, ...nom] = l.split('|'), nombre = nom.join('|').trim() || 'No lectivo';
  const partes = fs.trim().split(/\s+[-–a]\s+/);
  const a = leerF(partes[0]), b = partes[1] ? leerF(partes[1]) : null;
  if (!a || partes.length > 2 || (partes[1] && (!b || b < a))) return null;
  return b && b !== a ? [a, nombre, b] : [a, nombre];
}

export function tarjetaAjustes() {
  const c = X.curso(), k = calendarioDe(c);
  return `<div class="card"><h2>📅 Calendario escolar ${X.h(X.cursoId())}</h2>
    <p class="small">${k.provisional ? '⚠️ <b>Provisional</b>: estimado a partir de 2026-27. Cámbialo cuando la Junta publique la Orden del calendario escolar (suele ser en mayo).' : `✅ ${c?.calendario ? 'Guardado para este curso' : 'Oficial'} · ${X.h(k.fuente || '')}`}</p>
    <p class="small"><span class="chip">Clases desde ${X.fechaCorta(k.inicio)}</span> ${k.trim.map(t => `<span class="chip">${t.n}.º trim. hasta ${X.fechaCorta(t.fin)}</span>`).join(' ')} <span class="chip">${(k.noLectivos || []).length} no lectivos</span></p>
    <div class="fila" style="flex-wrap:wrap"><button class="btn mini sec no" data-act="editarCalendario">✏️ Revisar y cambiar</button>
      <button class="btn mini sec no" data-act="calendarioPdf">📄 Leer el PDF de la Junta</button></div>
    <p class="muted small">El PDF es el «Calendario escolar» de educa.jcyl.es (o la Orden del BOCYL). Se lee en este dispositivo y abre las fechas para que las revises; también puedes escribirlas a mano.</p>
    <p class="muted small">Lo usan Hoy (días sin clase), el diario, el calendario del curso, el seguimiento del temario y los informes por trimestre.</p></div>`;
}

// Lee el PDF de la Junta y abre el editor con lo encontrado (no guarda nada sin revisar)
async function calendarioPdf() {
  const c = X.curso(); if (!c) return X.toast('Primero crea o elige un curso.');
  const f = await X.elegirArchivo('.pdf'); if (!f) return;
  X.toast('Leyendo el PDF…', 2000);
  let p;
  try { p = await (await import('./calpdf.js')).leerCalendarioPdf(f); } catch (e) { return X.toast('No he podido leer el PDF: ' + (e.message || e), 7000); }
  if (!p.encontrados) return X.toast('No encuentro fechas del calendario escolar en ese PDF.', 6000);
  const anioPdf = Number((p.inicio || '').slice(0, 4));
  if (anioPdf && anioPdf !== Number(c.id.slice(0, 4)) && !confirm(`El PDF parece del curso ${anioPdf}-${String(anioPdf + 1).slice(2)} y el curso activo es ${c.id}. ¿Usarlo de todos modos?`)) return;
  const k = calendarioDe(c);
  // la fiesta local no viene en el PDF: se conserva la del calendario actual si cae dentro del nuevo curso
  const fin = p.fin.ESO || '9', locales = (k.noLectivos || []).filter(x => /local/i.test(x[1]) && x[0] >= (p.inicio || '0') && x[0] <= fin && !p.noLectivos.some(y => y[0] === x[0]));
  const base = { fuente: p.fuente, inicio: p.inicio || '', fin: { ESO: p.fin.ESO || '', BACH1: p.fin.BACH1 || '', BACH2: p.fin.BACH2 || '' },
    trim: p.trim || [1, 2, 3].map(n => ({ n, ini: '', fin: '' })), noLectivos: [...p.noLectivos, ...locales].sort((a, b) => a[0].localeCompare(b[0])) };
  const avisos = [...p.avisos, locales.length ? '' : 'Añade la fiesta local de tu municipio: no viene en el PDF.'].filter(Boolean);
  return editarCalendario({}, { base, avisos, encontrados: p.encontrados });
}

async function editarCalendario(_ = {}, desdePdf = null) {
  const c = X.curso(); if (!c) return X.toast('Primero crea o elige un curso.');
  const k = desdePdf?.base || calendarioDe(c), anio = Number(c.id.slice(0, 4));
  const campo = (n, t, v) => `<div><label class="campo">${t}</label><input name="${n}" value="${dmy(v)}" placeholder="dd/mm/aaaa" style="width:120px" required></div>`;
  const r = await X.modal(`<h2>📅 Calendario escolar · ${X.h(c.id)}</h2>
    ${desdePdf ? `<div class="aviso"><span>📄 Leído del PDF: ${desdePdf.encontrados} fechas. <b>Revísalas antes de guardar.</b>${desdePdf.avisos.map(a => '<br>⚠️ ' + X.h(a)).join('')}</span></div>` : ''}
    <p class="small">Escribe las fechas de la Orden del calendario escolar de Castilla y León (BOCYL) y añade la fiesta local. Formato dd/mm/aaaa. También puedes leerlas del PDF de la Junta.</p>
    <div class="fila" style="flex-wrap:wrap">${campo('inicio', 'Inicio de clases', k.inicio)}${campo('ESO', 'Fin ESO', k.fin.ESO)}${campo('BACH1', 'Fin 1.º Bach', k.fin.BACH1)}${campo('BACH2', 'Fin 2.º Bach', k.fin.BACH2)}</div>
    ${k.trim.map(t => `<div class="fila" style="flex-wrap:wrap">${campo(`t${t.n}i`, `${t.n}.º trim. desde`, t.ini) + campo(`t${t.n}f`, `${t.n}.º trim. hasta`, t.fin)}</div>`).join('')}
    <label class="campo">Días no lectivos: uno por línea, «fecha | nombre» o «desde - hasta | nombre»</label>
    <textarea name="nl" rows="10" style="width:100%;font-family:monospace">${X.h((k.noLectivos || []).map(lineaNL).join('\n'))}</textarea>
    <label class="campo">Fuente</label><input name="fuente" value="${X.h(k.provisional ? '' : k.fuente || '')}" placeholder="Orden EDU/…/${anio + 1} y fiesta local" style="width:100%">
    ${X.botonesModal('Guardar', '<button class="btn sec" value="pdf" formnovalidate style="margin-right:auto">📄 Leer PDF</button>' + (anio === 2026 && c.calendario ? '<button class="btn sec" value="def" formnovalidate>Volver al oficial 2026-27</button>' : ''))}`);
  if (!r) return;
  if (r._accion === 'pdf') return calendarioPdf();
  if (r._accion === 'def') { const { calendario, ...resto } = c; M.put('cursos', resto); X.toast('Calendario oficial 2026-27.'); return X.pintar(); }
  const F = {};
  for (const n of ['inicio', 'ESO', 'BACH1', 'BACH2', 't1i', 't1f', 't2i', 't2f', 't3i', 't3f']) { F[n] = leerF(r[n]); if (!F[n]) return X.toast(`Revisa la fecha «${r[n] || ''}».`); }
  const trim = [1, 2, 3].map(n => ({ n, ini: F[`t${n}i`], fin: F[`t${n}f`] }));
  const orden = F.inicio <= trim[0].ini && trim.every(t => t.ini < t.fin) && trim[0].fin < trim[1].ini && trim[1].fin < trim[2].ini;
  if (!orden) return X.toast('Revisa los trimestres: van en orden, sin solaparse, y el 1.º empieza con las clases.');
  if (F.BACH2 > F.ESO || F.BACH1 > F.ESO || F.ESO < trim[2].ini) return X.toast('Revisa los finales de curso: el de ESO es el último y cae en el 3.er trimestre.');
  const noLectivos = [], malas = [];
  for (const l of String(r.nl || '').split('\n').map(x => x.trim()).filter(Boolean)) { const x = leerLineaNL(l); x ? noLectivos.push(x) : malas.push(l); }
  if (malas.length) return X.toast('No entiendo estas líneas: ' + malas.slice(0, 3).join(' · '));
  noLectivos.sort((x, y) => x[0].localeCompare(y[0]));
  M.put('cursos', { ...c, calendario: { fuente: String(r.fuente || '').trim() || 'Introducido a mano', inicio: F.inicio, fin: { ESO: F.ESO, BACH1: F.BACH1, BACH2: F.BACH2 }, trim, noLectivos } });
  X.toast('Calendario guardado.'); X.pintar();
}
