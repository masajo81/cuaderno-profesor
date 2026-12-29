// ======================================================================
// Stilus: importar listados descargados (contactos, faltas, incidencias)
// y preparar el parte de faltas para pasarlo a mano. Todo en el dispositivo.
// ======================================================================
import * as M from './model.js';
import * as EV from './evaluacion.js';
import * as AC from './actas.js';
import { MATERIAS_BACH } from './actas.js';

let X;
let IMP = null;                 // importación en revisión
let semana = null;              // lunes de la semana del parte

const ESTADO = { F: 'Falta', R: 'Retraso', J: 'Justificada' };
const sumar = (f, d) => { const x = M.deIso(f); x.setDate(x.getDate() + d); return M.iso(x); };
const lunes = f => { const d = M.deIso(f); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return M.iso(d); };

export function instalar(ctx) {
  X = ctx;
  document.addEventListener('change', e => {
    const t = e.target; if (!IMP) return;
    if (t.matches?.('.sti-col')) { IMP.mapa[t.dataset.campo] = t.value === '' ? null : Number(t.value); recalcular(); X.pintar(); }
    if (t.id === 'sti-tipo') { IMP.tipo = t.value; IMP.mapa = autoMapa(IMP.cab, IMP.tipo); recalcular(); X.pintar(); }
    if (t.matches?.('.sti-al')) { IMP.manual[t.dataset.n] = t.value; recalcular(); X.pintar(); }
  });
  return { VISTAS: { stilus: vStilus }, SECCION: { stilus: 'hoy' }, ACCIONES, fichaAlumno, faltasDe, resumenStilus: resumenDe, conectar: o => Object.assign(X, o) };
}

// ---------------- lectura de archivos ----------------
async function leerTabla(f) {
  if (/\.xls$/i.test(f.name)) throw new Error('Es un .xls antiguo: ábrelo en Excel y guárdalo como .xlsx (o CSV).');
  if (/\.(csv|txt)$/i.test(f.name)) {
    const buf = await f.arrayBuffer();
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('�')) txt = new TextDecoder('windows-1252').decode(buf);
    const sep = (txt.split('\n')[0].match(/;/g) || []).length >= (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    return txt.split(/\r?\n/).filter(l => l.trim()).map(l => {
      const r = []; let cur = '', q = false;
      for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { r.push(cur.trim()); cur = ''; } else cur += ch; }
      r.push(cur.trim()); return r;
    });
  }
  const hojas = await EV.abrirExcel(f), filas = await hojas[0].leer();
  return Object.keys(filas).map(Number).sort((a, b) => a - b).map(n => { const o = filas[n], max = Math.max(0, ...Object.keys(o).map(Number)); return Array.from({ length: max + 1 }, (_, i) => o[i] ?? ''); });
}

// ---------------- columnas ----------------
const CAMPOS = {
  contactos: { nombre: 'Alumno/a (nombre completo)', apellidos: 'Apellidos', nombrePila: 'Nombre', tel_al: 'Teléfono del alumno', email_al: 'Correo del alumno',
    f1_nombre: 'Familiar 1: nombre', f1_tel: 'Familiar 1: teléfono', f1_email: 'Familiar 1: correo', f2_nombre: 'Familiar 2: nombre', f2_tel: 'Familiar 2: teléfono', f2_email: 'Familiar 2: correo' },
  faltas: { nombre: 'Alumno/a (nombre completo)', apellidos: 'Apellidos', nombrePila: 'Nombre', fecha: 'Fecha', hora: 'Hora / sesión', materia: 'Materia', tipo: 'Tipo de falta', justificada: 'Justificada (sí/no)' },
  incidencias: { nombre: 'Alumno/a (nombre completo)', apellidos: 'Apellidos', nombrePila: 'Nombre', fecha: 'Fecha', tipo: 'Tipo / gravedad', descripcion: 'Descripción', medida: 'Medida', profesor: 'Profesor/a' }
};
const st = s => EV.sinTildes(s);
function campoDe(c, tipo) {
  const s = st(c), fam = /padre|progenitor ?1|tutor ?1|tutor\/a ?1|primer tutor/.test(s) ? 'f1' : /madre|progenitor ?2|tutor ?2|tutor\/a ?2|segundo tutor/.test(s) ? 'f2' : null;
  const tel = /tel|movil|telf/.test(s), mail = /mail|correo/.test(s);
  if (tipo === 'contactos' && fam) return tel ? fam + '_tel' : mail ? fam + '_email' : fam + '_nombre';
  if (tipo === 'contactos' && tel) return /alumn/.test(s) ? 'tel_al' : 'f1_tel';
  if (tipo === 'contactos' && mail) return /alumn/.test(s) ? 'email_al' : 'f1_email';
  if (/^apellidos? y nombre|^nombre y apellidos|^alumno|^alumna|^estudiante|nombre completo/.test(s)) return 'nombre';
  if (/^apellido/.test(s)) return 'apellidos';
  if (/^nombre$/.test(s)) return 'nombrePila';
  if (/^fecha|^dia$/.test(s)) return 'fecha';
  if (tipo === 'faltas' && /^hora|sesion|franja|tramo/.test(s)) return 'hora';
  if (/materia|asignatura|area/.test(s)) return 'materia';
  if (/justific/.test(s) && tipo === 'faltas') return 'justificada';
  if (/^tipo|gravedad|clase de|^falta$|calificacion/.test(s)) return 'tipo';
  if (/descrip|hecho|motivo|observ/.test(s)) return 'descripcion';
  if (/medida|sancion|correccion/.test(s)) return 'medida';
  if (/profesor|docente/.test(s)) return 'profesor';
  return null;
}
function autoMapa(cab, tipo) {
  const m = {};
  cab.forEach((c, i) => { const k = campoDe(c, tipo); if (k && CAMPOS[tipo][k] && m[k] == null) m[k] = i; });
  return m;
}
function adivinarTipo(cab) {
  const s = cab.map(st).join('|');
  if (/tel|correo|mail|padre|madre|tutor/.test(s)) return 'contactos';
  if (/justific|retraso|sesion|hora/.test(s)) return 'faltas';
  if (/gravedad|medida|sancion|conducta|incidencia|descrip/.test(s)) return 'incidencias';
  return 'faltas';
}
function filaCabecera(t) {
  let mejor = 0, pts = -1;
  t.slice(0, 15).forEach((f, i) => { const n = f.filter(c => c !== '' && campoDe(c, 'contactos') || campoDe(c, 'faltas') || campoDe(c, 'incidencias')).length; if (n > pts) { pts = n; mejor = i; } });
  return mejor;
}

// ---------------- alumnado ----------------
const tokens = s => st(s).replace(/[^a-zñ ]/g, ' ').split(' ').filter(Boolean).sort().join(' ');
function indiceAlumnos() {
  const al = X.gruposCurso().flatMap(g => X.alumnosDe(g.id));
  // Varios alumnos pueden compartir nombre en distintos grupos: se guarda la lista y se prefiere el grupo de tutoría.
  const tut = new Set(X.gruposCurso().filter(g => g.tutoria).map(g => g.id));
  const orden = [...al].sort((a, b) => (tut.has(b.grupo) ? 1 : 0) - (tut.has(a.grupo) ? 1 : 0));
  const idx = new Map();
  for (const a of orden) { const k = tokens(`${a.apellidos} ${a.nombre}`); if (!idx.has(k)) idx.set(k, a.id); }
  // Búsqueda tolerante: nombre exacto; si no, el único alumno cuyos nombres estén todos en el del archivo
  // (o al revés), p. ej. con o sin segundo apellido. Primero en el grupo de tutoría.
  const buscar = n => {
    const k = tokens(n); if (idx.has(k)) return idx.get(k);
    const t = new Set(k.split(' ').filter(Boolean)); if (t.size < 2) return '';
    const cand = orden.filter(a => { const u = tokens(`${a.apellidos} ${a.nombre}`).split(' ').filter(Boolean); return u.length >= 2 && (u.every(x => t.has(x)) || [...t].every(x => u.includes(x))); });
    const enTut = cand.filter(a => tut.has(a.grupo));
    return (enTut.length === 1 ? enTut[0].id : cand.length === 1 ? cand[0].id : '');
  };
  return { al, idx, buscar };
}
function nombreDeFila(f, m) {
  if (m.nombre != null && f[m.nombre]) return String(f[m.nombre]);
  return [m.apellidos != null ? f[m.apellidos] : '', m.nombrePila != null ? f[m.nombrePila] : ''].filter(Boolean).join(', ');
}
function fechaDe(v) {
  if (typeof v === 'number' && v > 20000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
  const s = String(v || '').trim(); let r;
  if ((r = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) return `${r[3].length === 2 ? '20' + r[3] : r[3]}-${r[2].padStart(2, '0')}-${r[1].padStart(2, '0')}`;
  if ((r = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return r[0];
  return null;
}
const siNo = v => /^(s|si|sí|x|1|true|j|justificada)$/i.test(String(v ?? '').trim());
function estadoDe(tipo, just) {
  const s = st(tipo);
  if (siNo(just) || /justif/.test(s) && !/injustif|no justif/.test(s)) return 'J';
  if (/retras/.test(s)) return 'R';
  return 'F';
}
function convDe(t) {
  const s = st(t);
  if (/grave|perjudicial/.test(s)) return 'grave';
  if (/positiv|felicit|reconoc/.test(s)) return 'positivo';
  if (/oral|verbal/.test(s)) return 'amon-oral';
  if (/amonest|escrit|apercib/.test(s)) return 'amon-escrita';
  return 'contraria';
}

function recalcular() {
  const { buscar } = indiceAlumnos();
  if (IMP.tipo === 'pdfInc') { IMP.filas = IMP.inc.alumnos.map(r => ({ r, n: r.nombre, id: IMP.manual[r.nombre] ?? (buscar(r.nombre) || null) ?? '' })); return; }
  if (IMP.tipo === 'informe') { IMP.filas = IMP.inf.alumnos.map(r => ({ r, n: r.nombre, id: IMP.manual[r.nombre] ?? (buscar(r.nombre) || null) ?? '' })); return; }
  IMP.filas = IMP.datos.map(f => {
    const n = nombreDeFila(f, IMP.mapa);
    const id = IMP.manual[n] ?? (buscar(n) || null) ?? '';
    return { f, n, id };
  }).filter(x => x.n && x.f.some(c => c !== ''));
}

// ---------------- vista ----------------
function vStilus() {
  const cab = X.cabecera('🔄 Stilus', '', '#hoy');
  return cab + (IMP ? (IMP.tipo === 'informe' ? revisionInforme() : IMP.tipo === 'pdfInc' ? revisionIncidencias() : revision()) : parte() + `<div class="card no-imprimir"><h2>📥 Importar un listado de Stilus</h2>
    <p class="small">Sube el PDF del informe <b>«Faltas de grupo por materia»</b> (Stilus Ausencias › Tutoría › Informes), el <b>«Resumen de incidencias de comportamiento»</b>, el <b>acta de evaluación</b> (se abre en Tutoría) o un listado en <b>Excel (.xlsx) o CSV</b>: datos de contacto, faltas o incidencias. La app lo lee aquí mismo; no sale de tu dispositivo.</p>
    <button class="btn" data-act="stiImportar">📥 Elegir archivo</button>
    <p class="muted small">Reconoce las columnas por su nombre y te deja corregirlas antes de importar. Si se vuelve a importar el mismo listado no se duplica nada.</p></div>`);
}

function revision() {
  const T = CAMPOS[IMP.tipo], { al } = indiceAlumnos();
  const ok = IMP.filas.filter(x => x.id && x.id !== '-').length, nombres = [...new Set(IMP.filas.map(x => x.n))];
  const sinId = nombres.filter(n => !IMP.filas.find(x => x.n === n)?.id);
  const sel = k => `<select class="sti-col" data-campo="${k}"><option value="">—</option>${IMP.cab.map((c, i) => `<option value="${i}" ${IMP.mapa[k] === i ? 'selected' : ''}>${X.h(c || `Columna ${i + 1}`)}</option>`).join('')}</select>`;
  const falta = IMP.mapa.nombre == null && IMP.mapa.apellidos == null ? '<p class="aviso">Indica qué columna tiene el nombre del alumno.</p>' : '';
  return `<div class="card"><h2>📥 Revisa antes de importar</h2>
    <p class="small">Archivo: <b>${X.h(IMP.archivo)}</b> · ${IMP.datos.length} filas · Es un listado de
      <select id="sti-tipo">${['contactos', 'faltas', 'incidencias'].map(t => `<option value="${t}" ${t === IMP.tipo ? 'selected' : ''}>${{ contactos: 'datos de contacto', faltas: 'faltas de asistencia', incidencias: 'incidencias / convivencia' }[t]}</option>`).join('')}</select></p>
    <table class="tabla"><thead><tr><th class="izq">Dato</th><th class="izq">Columna del archivo</th></tr></thead>
      <tbody>${Object.entries(T).map(([k, t]) => `<tr><td class="izq">${t}</td><td class="izq">${sel(k)}</td></tr>`).join('')}</tbody></table>
    ${falta}
    <p class="small"><b>${ok}</b> filas de alumnado reconocido${sinId.length ? ` · <span class="n-f">${sinId.length} nombres sin reconocer</span>` : ''}.</p>
    ${sinId.length ? `<details open><summary class="small">Asignar los nombres no reconocidos</summary><table class="tabla"><tbody>${sinId.map(n => `<tr class="aviso-fila"><td class="izq">${X.h(n)}</td><td>→</td><td class="izq"><select class="sti-al" data-n="${X.h(n)}"><option value="">— no importar —</option>${al.map(a => `<option value="${a.id}">${X.h(X.nombreAl(a))} (${X.h(M.get('grupos', a.grupo)?.nombre || '')})</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></details>` : ''}
    <div class="fila" style="margin-top:8px"><button class="btn" data-act="stiConfirmar">Importar</button><button class="btn sec" data-act="stiCancelar">Cancelar</button></div></div>`;
}

// ---------------- informe PDF «Faltas de grupo por materia» ----------------
const nomMat = c => MATERIAS_BACH[c] || c;
function revisionInforme() {
  const { inf } = IMP, { al } = indiceAlumnos();
  const ok = IMP.filas.filter(x => x.id).length, sinId = IMP.filas.filter(x => !x.id);
  return `<div class="card"><h2>📥 Informe de faltas por materia: revisa antes de importar</h2>
    <p class="small">Grupo: <b>${X.h(inf.grupo || '¿?')}</b> · Periodo: <b>${inf.desde ? X.fechaCorta(inf.desde) : '¿?'} – ${inf.hasta ? X.fechaCorta(inf.hasta) : '¿?'}</b> · ${inf.alumnos.length} alumnos · ${inf.materias.length} materias (${inf.materias.map(m => `<abbr title="${X.h(nomMat(m))}">${X.h(m)}</abbr>`).join(', ')})</p>
    <p class="small"><b>${ok}</b> reconocidos${sinId.length ? ` · <span class="n-f">${sinId.length} por asignar</span>` : ''}.</p>
    ${sinId.length ? `<table class="tabla"><tbody>${sinId.map(x => `<tr class="aviso-fila"><td class="izq">${X.h(x.n)}</td><td>→</td><td class="izq"><select class="sti-al" data-n="${X.h(x.n)}"><option value="">— no importar —</option>${al.map(a => `<option value="${a.id}">${X.h(X.nombreAl(a))} (${X.h(M.get('grupos', a.grupo)?.nombre || '')})</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : ''}
    <div class="fila" style="margin-top:8px"><button class="btn" data-act="stiConfirmar">Importar</button><button class="btn sec" data-act="stiCancelar">Cancelar</button></div>
    <p class="muted small">Cada importación guarda el resumen de ese periodo; la ficha muestra el más reciente. I = injustificadas, J = justificadas, R = retrasos.</p></div>`;
}
function confirmarInforme() {
  const { inf } = IMP; let n = 0;
  for (const { r, id } of IMP.filas) {
    if (!id) continue;
    M.put('stilus_faltas', { id: `stfr|${id}|${inf.desde}|${inf.hasta}`, alumno: id, tipo: 'resumen', desde: inf.desde, hasta: inf.hasta, total: r.total, materias: r.materias }, { silencioso: true }); n++;
  }
  M.tocar(); IMP = null; X.toast(`Informe importado: ${n} alumnos.`, 5000); X.pintar();
}
function tarjetaResumen(rs) {
  const t = rs.total || {}, mats = Object.entries(rs.materias || {}).sort((a, b) => (b[1].I + b[1].J) - (a[1].I + a[1].J));
  const alerta = p => p != null && p >= 15 ? 'n-f' : '';
  return `<div class="card" style="overflow-x:auto"><h2>📋 Faltas según Stilus</h2>
    <p class="small">Del ${X.fechaCorta(rs.desde)} al ${X.fechaCorta(rs.hasta)} · <b>${t.I ?? 0}</b> injustificadas · <b>${t.J ?? 0}</b> justificadas · <b>${t.R ?? 0}</b> retrasos${t.pct != null ? ` · <b class="${alerta(t.pct)}">${t.pct} %</b> de las horas` : ''}</p>
    <table class="tabla"><thead><tr><th class="izq">Materia</th><th title="Injustificadas">I</th><th title="Justificadas">J</th><th title="Retrasos">R</th><th>% horas</th></tr></thead>
    <tbody>${mats.map(([m, d]) => `<tr><td class="izq">${X.h(nomMat(m))}</td><td>${d.I}</td><td>${d.J}</td><td>${d.R}</td><td class="${alerta(d.pct)}">${d.pct ?? ''}${d.pct != null ? ' %' : ''}</td></tr>`).join('')}</tbody></table>
    <p class="muted small">% = (injustificadas + justificadas) × 100 / horas lectivas de la materia en el periodo.</p></div>`;
}

// ---------------- informe PDF «Resumen de incidencias de comportamiento» ----------------
// Tipo de la app (Tutoría › Convivencia) según la gravedad y la medida de Stilus.
function convIncidencia(x) {
  const g = st(x.gravedad + ' ' + x.tipo), m = st(x.medida);
  if (/grave|perjudicial/.test(g) && !/leve/.test(g)) return 'grave';
  if (/expuls|suspens|privaci|cambio de grupo/.test(m)) return 'contraria';
  if (/escrit/.test(m)) return 'amon-escrita';
  if (/amonest|oral|verbal|publica|privada/.test(m)) return 'amon-oral';
  return 'contraria';
}
const idIncidencia = (al, x) => `sti|${al}|${x.fecha}|${(x.materia || '').toLowerCase()}|${st(x.hechos).replace(/[^a-z0-9]/g, '').slice(0, 24)}`;
function revisionIncidencias() {
  const { inc } = IMP, { al } = indiceAlumnos();
  const ok = IMP.filas.filter(x => x.id), sinId = IMP.filas.filter(x => !x.id);
  const nuevas = ok.reduce((s, x) => s + x.r.incidencias.filter(i => !M.get('tut_convivencia', idIncidencia(x.id, i))).length, 0);
  const CV = X.CONV || {};
  const filas = IMP.filas.flatMap(x => x.r.incidencias.map(i => `<tr class="${x.id ? '' : 'apagada'}"><td class="izq">${X.h(x.n)}</td><td>${i.fecha ? X.fechaCorta(i.fecha) : '¿?'}</td><td>${X.h(i.materia || '—')}</td><td class="izq small">${X.h(i.tipo ? i.tipo + ' · ' : '')}${X.h(i.hechos.slice(0, 140))}${i.hechos.length > 140 ? '…' : ''}</td><td class="small">${X.h(i.gravedad)}</td><td class="izq small">${X.h(i.medida)}${i.desde ? ` (${X.fechaCorta(i.desde)}–${X.fechaCorta(i.hasta)})` : ''}</td><td class="small">${X.h(CV[convIncidencia(i)]?.t || convIncidencia(i))}</td></tr>`)).join('');
  return `<div class="card" style="overflow-x:auto"><h2>📥 Resumen de incidencias: revisa antes de importar</h2>
    <p class="small"><b>${inc.alumnos.length}</b> alumnos · <b>${inc.total}</b> incidencias · <b>${ok.length}</b> alumnos reconocidos${sinId.length ? ` · <span class="n-f">${sinId.length} por asignar</span>` : ''} · <b>${nuevas}</b> incidencias nuevas (las ya importadas no se duplican).</p>
    ${sinId.length ? `<table class="tabla"><tbody>${sinId.map(x => `<tr class="aviso-fila"><td class="izq">${X.h(x.n)}</td><td>→</td><td class="izq"><select class="sti-al" data-n="${X.h(x.n)}"><option value="">— no importar —</option>${al.map(a => `<option value="${a.id}">${X.h(X.nombreAl(a))}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : ''}
    <table class="tabla"><thead><tr><th class="izq">Alumno/a</th><th>Fecha</th><th>Materia</th><th class="izq">Hechos</th><th>Gravedad</th><th class="izq">Medida</th><th>Se guarda como</th></tr></thead><tbody>${filas}</tbody></table>
    <div class="fila" style="margin-top:8px"><button class="btn" data-act="stiConfirmar">Importar</button><button class="btn sec" data-act="stiCancelar">Cancelar</button></div>
    <p class="muted small">Se guardan en Tutoría › Convivencia, marcadas como «de Stilus» (no salen en el parte para pasar a Stilus).</p></div>`;
}
function confirmarIncidencias() {
  let n = 0;
  for (const { r, id } of IMP.filas) {
    if (!id) continue;
    for (const i of r.incidencias) {
      const rid = idIncidencia(id, i), prev = M.get('tut_convivencia', rid) || {};
      const desc = [i.tipo, i.hechos].filter(Boolean).join(': ') + (i.gravedad ? ` (${i.gravedad.toLowerCase()})` : '');
      const medida = [i.medida, i.detalle, i.desde ? `del ${X.fechaCorta(i.desde)} al ${X.fechaCorta(i.hasta)}` : ''].filter(Boolean).join(' · ');
      M.put('tut_convivencia', { ...prev, id: rid, alumno: id, fecha: i.fecha || M.iso(new Date()), tipo: convIncidencia(i), descripcion: desc, medida, profesor: i.profesor, materia: i.materia, gravedad: i.gravedad, stilus: true, origen: 'stilus' }, { silencioso: true }); n++;
    }
  }
  const sin = IMP.filas.filter(x => !x.id).reduce((s, x) => s + x.r.incidencias.length, 0);
  M.tocar(); IMP = null; X.toast(`Incidencias importadas: ${n}${sin ? ` · ${sin} sin importar (alumno sin asignar)` : ''}. Están en Tutoría › Convivencia y en la ficha de cada alumno.`, 7000); X.pintar();
}

// ---------------- parte de faltas ----------------
function parte() {
  const hoy = M.iso(new Date()); semana ||= lunes(hoy);
  const fin = sumar(semana, 6), fr = X.curso()?.franjas || [];
  const hora = n => { const f = fr.find(x => String(x.n) === String(n)); return f ? `${n}.ª (${f.inicio})` : `${n}.ª`; };
  const ses = M.all('sesiones', s => s.fecha >= semana && s.fecha <= fin && s.asis && Object.keys(s.asis).length && !s.sim)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.franja) - Number(b.franja));
  const conv = M.all('tut_convivencia', c => c.fecha >= semana && c.fecha <= fin && !c.stilus && !c.origen);
  const pend = M.all('sesiones', s => s.asis && Object.keys(s.asis).length && !s.stilus && !s.sim && s.fecha <= hoy).length;
  const dias = [...new Set(ses.map(s => s.fecha))];
  const bloque = d => `<h3 class="sti-dia">${X.fechaCorta(d)}</h3>${ses.filter(s => s.fecha === d).map(s => {
    const cl = M.get('clases', s.clase);
    const al = Object.entries(s.asis).map(([id, e]) => ({ a: M.get('alumnos', id), e })).filter(x => x.a).sort((x, y) => X.nombreAl(x.a).localeCompare(X.nombreAl(y.a), 'es'));
    return `<div class="sti-ses ${s.stilus ? 'hecho' : ''}"><label class="check no-imprimir"><input type="checkbox" class="sti-ok" data-act="stiPasado" data-id="${s.id}" ${s.stilus ? 'checked' : ''}> pasado</label>
      <b>${hora(s.franja)} · ${X.h(cl?.corto || cl?.nombre || '')}</b>
      <ul>${al.map(x => `<li><span class="chip est-${x.e.toLowerCase()}">${ESTADO[x.e]}${x.e === 'R' && s.retrasos?.[x.a.id] ? ' ' + s.retrasos[x.a.id] + ' min' : ''}</span> ${X.h(X.nombreAl(x.a))}</li>`).join('')}</ul></div>`;
  }).join('')}`;
  return `<div class="card"><div class="fila" style="flex-wrap:wrap"><h2>📤 Parte para Stilus</h2>
      <div class="dia-nav no-imprimir"><button class="icono" data-act="stiSemana" data-d="-7">◀</button><span class="small">Semana del ${X.fechaCorta(semana)}</span><button class="icono" data-act="stiSemana" data-d="7">▶</button>
      ${semana !== lunes(hoy) ? '<button class="btn mini sec" data-act="stiSemana" data-d="0">Esta semana</button>' : ''}</div></div>
    <p class="small">${pend ? `⏳ <b>${pend}</b> ${pend === 1 ? 'sesión' : 'sesiones'} con faltas sin pasar a Stilus (en total).` : '✅ Todo pasado a Stilus.'} Marca «pasado» cuando las anotes allí.</p>
    ${dias.length ? dias.map(bloque).join('') + (ses.some(s => !s.stilus) ? '<button class="btn mini sec no-imprimir" data-act="stiTodoPasado">Marcar toda la semana como pasada</button>' : '') : '<div class="vacio">Sin faltas ni retrasos esta semana.</div>'}
    ${conv.length ? `<h3 class="sti-dia">Incidencias sin anotar en Stilus</h3><ul class="lista">${conv.map(c => { const a = M.get('alumnos', c.alumno); return `<li>${X.fechaCorta(c.fecha)} · ${X.h(a ? X.nombreAl(a) : '')} · ${X.h(c.descripcion || '').slice(0, 80)} <button class="btn mini sec no-imprimir" data-act="stiConvPasada" data-id="${c.id}">✓ anotada</button></li>`; }).join('')}</ul>` : ''}
  </div>`;
}

// ---------------- datos para la ficha de tutoría ----------------
export function faltasDe(alId) { return M.all('stilus_faltas', f => f.alumno === alId && f.tipo !== 'resumen'); }
const resumenDe = alId => M.all('stilus_faltas', f => f.alumno === alId && f.tipo === 'resumen').sort((a, b) => (b.hasta || '').localeCompare(a.hasta || ''))[0];
function fichaAlumno(a) {
  const rs = resumenDe(a.id), fs = faltasDe(a.id); if (!fs.length && !rs) return '';
  if (rs) return tarjetaResumen(rs);
  const n = k => fs.filter(f => f.estado === k).length;
  const porMat = {}; for (const f of fs) if (f.estado !== 'R') porMat[f.materia || '—'] = (porMat[f.materia || '—'] || 0) + 1;
  const ult = fs.map(f => f.fecha).sort().at(-1);
  return `<div class="card"><h2>📋 Faltas según Stilus</h2>
    <p class="small"><b>${n('F')}</b> sin justificar · <b>${n('J')}</b> justificadas · <b>${n('R')}</b> retrasos · última: ${X.fechaCorta(ult)}</p>
    <p class="small">${Object.entries(porMat).sort((x, y) => y[1] - x[1]).map(([m, k]) => `<span class="chip">${X.h(m)}: ${k}</span>`).join(' ')}</p></div>`;
}

// ---------------- acciones ----------------
const ACCIONES = {
  async stiImportar() {
    const f = await X.elegirArchivo('.xlsx,.csv,.txt,.xls,.pdf'); if (!f) return;
    if (/\.pdf$/i.test(f.name)) {
      let inf, inc; try { inf = await AC.leerInformeFaltas(f); } catch (e) { try { inc = await AC.leerIncidencias(f); } catch (e2) {
        // ¿Acta de evaluación? Se pasa a la importación de Tutoría (notas de todas las materias).
        let esActa = false; try { await AC.leerActa(f); esActa = true; } catch (e3) { }
        if (esActa && X.importarActa) { X.toast('Es un acta de evaluación: la abro en Tutoría para revisarla.', 4000); return X.importarActa({ archivo: f }); }
        return X.toast('No reconozco el PDF: debe ser el informe de faltas por materia, el resumen de incidencias o el acta de evaluación de Stilus.', 7000); } }
      if (inc) { IMP = { tipo: 'pdfInc', archivo: f.name, inc, manual: {} }; recalcular(); location.hash = 'stilus'; return X.pintar(); }
      IMP = { tipo: 'informe', archivo: f.name, inf, manual: {} }; recalcular(); location.hash = 'stilus'; return X.pintar();
    }
    let t; try { t = await leerTabla(f); } catch (e) { return X.toast(e.message, 6000); }
    const h = filaCabecera(t), cab = (t[h] || []).map(c => String(c ?? '').trim());
    const tipo = adivinarTipo(cab);
    IMP = { archivo: f.name, cab, datos: t.slice(h + 1), tipo, mapa: autoMapa(cab, tipo), manual: {} };
    recalcular(); location.hash = 'stilus'; X.pintar();
  },
  stiCancelar() { IMP = null; X.pintar(); },
  stiConfirmar() {
    if (IMP.tipo === 'informe') return confirmarInforme();
    if (IMP.tipo === 'pdfInc') return confirmarIncidencias();
    const { tipo, mapa: m } = IMP; let n = 0, fam = 0;
    const v = (f, k) => m[k] != null ? f[m[k]] : '';
    for (const { f, id } of IMP.filas) {
      if (!id) continue;
      if (tipo === 'faltas') {
        const fecha = fechaDe(v(f, 'fecha')); if (!fecha) continue;
        const rid = `stf|${id}|${fecha}|${v(f, 'hora')}|${st(v(f, 'materia'))}`;
        M.put('stilus_faltas', { id: rid, alumno: id, fecha, hora: String(v(f, 'hora') || ''), materia: String(v(f, 'materia') || ''), estado: estadoDe(v(f, 'tipo'), v(f, 'justificada')) }, { silencioso: true }); n++;
      } else if (tipo === 'incidencias') {
        const fecha = fechaDe(v(f, 'fecha')); if (!fecha) continue;
        const desc = String(v(f, 'descripcion') || ''), rid = `stc|${id}|${fecha}|${st(desc).slice(0, 40)}`;
        const prev = M.get('tut_convivencia', rid) || {};
        M.put('tut_convivencia', { ...prev, id: rid, alumno: id, fecha, tipo: convDe(v(f, 'tipo')), descripcion: desc, medida: String(v(f, 'medida') || ''), profesor: String(v(f, 'profesor') || ''), stilus: true, origen: 'stilus' }, { silencioso: true }); n++;
      } else {
        const fi = M.get('tut_fichas', id) || { id, familia: [] }, familia = [...(fi.familia || [])];
        for (const [p, par] of [['f1', /madre/i.test(IMP.cab[m.f1_nombre] || '') ? 'Madre' : 'Padre / tutor 1'], ['f2', /padre/i.test(IMP.cab[m.f2_nombre] || '') ? 'Padre' : 'Madre / tutor 2']]) {
          const d = { nombre: String(v(f, p + '_nombre') || '').trim(), tel: String(v(f, p + '_tel') || '').trim(), email: String(v(f, p + '_email') || '').trim() };
          if (!d.nombre && !d.tel && !d.email) continue;
          const ya = familia.find(x => (d.tel && x.tel === d.tel) || (d.email && x.email === d.email) || (d.nombre && st(x.nombre) === st(d.nombre)));
          if (ya) Object.assign(ya, Object.fromEntries(Object.entries(d).filter(([, x]) => x)));
          else { familia.push({ ...d, nombre: d.nombre || par, parentesco: par }); fam++; }
        }
        const extra = {}; if (v(f, 'tel_al')) extra.telAlumno = String(v(f, 'tel_al')); if (v(f, 'email_al')) extra.emailAlumno = String(v(f, 'email_al'));
        M.put('tut_fichas', { ...fi, ...extra, familia }, { silencioso: true }); n++;
      }
    }
    M.tocar(); IMP = null;
    X.toast(tipo === 'contactos' ? `Contactos importados: ${n} alumnos · ${fam} familiares nuevos.` : `Importados ${n} registros de ${tipo}.`, 5000); X.pintar();
  },
  stiSemana({ d }) { const hoy = M.iso(new Date()); semana = Number(d) ? sumar(semana || lunes(hoy), Number(d)) : lunes(hoy); X.pintar(); },
  stiPasado({ id }) { const s = M.get('sesiones', id); M.put('sesiones', { ...s, stilus: !s.stilus }); X.pintar(); },
  stiTodoPasado() { const fin = sumar(semana, 6); for (const s of M.all('sesiones', s => s.fecha >= semana && s.fecha <= fin && s.asis && Object.keys(s.asis).length && !s.stilus)) M.put('sesiones', { ...s, stilus: true }, { silencioso: true }); M.tocar(); X.pintar(); },
  stiConvPasada({ id }) { const c = M.get('tut_convivencia', id); M.put('tut_convivencia', { ...c, stilus: true }); X.pintar(); }
};
