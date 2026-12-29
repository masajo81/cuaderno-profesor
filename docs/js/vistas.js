// Pantallas principales: Hoy, Clases, Clase, Pasar lista, Ficha del alumno, Grupos y Horario.
import * as C from './crypto.js';
import * as M from './model.js';
import * as ST from './storage.js';
import { importarHorario, alumnadoFicticio } from './horario.js';
import * as CU from './curriculo.js';
import * as EV from './evaluacion.js';
import * as SIM from './simulacion.js';
import * as TUT from './tutoria.js';
import * as CAL from './calendario.js';
import * as EX from './excel.js';
import { AYUDA, ATAJOS } from './ayuda.js';
import * as INC from './incidencias.js';
import { ESTADOS, MARCAS, alumnosClase, alumnosDe, alumnosVista, buscarSesion, clasesCurso, clasesDeAlumno, clsNota, colorClase, cursa, curso, fmt, franjaInfo, gTag, grupoSel, gruposCurso, nombreAl, resumenAsis, sesionesDe, siguienteClase, statsAlumno, tareasPara, ultimaSesion } from './datos.js';
import { ajustes, cursoId, fechaVista, ocultoRev, revision, setFechaVista, setTabClase, tabClase } from './estado.js';
import { fichaNotas, vNotas, vProgramacion } from './notas.js';
import { cabecera, cajaBuscar, imprimir, pintar, router, vistaActual } from './nucleo.js';
import { $, botonesModal, br, dictarBtn, fechaCorta, fechaLarga, h, horaMin, modal, toast } from './ui.js';

// ======================================================================
// Vista: HOY
// ======================================================================
// Avisos de otros módulos en la pantalla Hoy (reuniones, tutoría…)
export const AVISOS_HOY = [];
export function avisos() {
  const out = [], e = ST.estado;
  if (ST.esPC && e.permiso === 'sin-carpeta') out.push(`<div class="aviso"><span>💾 Conecta la carpeta de OneDrive para guardar ahí tus datos y las copias automáticas.</span><button class="btn mini" data-act="conectar">Conectar</button></div>`);
  if (ST.esPC && e.permiso === 'prompt') out.push(`<div class="aviso"><span>🔐 Edge pide confirmar el acceso a la carpeta de OneDrive.</span><button class="btn mini" data-act="reconectar">Permitir</button></div>`);
  if (!C.tieneRecuperacion() && !revision) out.push(`<div class="aviso"><span>🔑 Crea tu <b>clave de recuperación</b>: si olvidas la contraseña, es la única forma de abrir tus datos.</span><button class="btn mini" data-act="crearRecuperacion">Crear</button></div>`);
  if (!ST.esPC && e.pendienteEnviar) out.push(`<div class="aviso"><span>↑ Tienes cambios sin enviar a OneDrive. Comprueba que la app OneDrive tiene activa la cuenta de <b>Educacyl</b>.</span><button class="btn mini" data-act="enviar">Enviar</button></div>`);
  if (e.error) out.push(`<div class="aviso ko"><span>✕ ${h(e.error)}</span></div>`);
  const dDesc = ajustes.ultimaDescarga ? Math.floor((Date.now() - M.deIso(ajustes.ultimaDescarga)) / 864e5) : null;
  if (curso() && !revision && (dDesc == null || dDesc >= 30)) out.push(`<div class="aviso info"><span>🗄️ ${dDesc == null ? 'Aún no has guardado' : 'Hace ' + dDesc + ' días que no guardas'} una copia cifrada fuera de OneDrive (pendrive o disco). Conviene hacerlo una vez al mes.</span><button class="btn mini" data-act="descargar">⬇ Copia cifrada</button></div>`);
  const sinAl = gruposCurso().filter(g => !alumnosDe(g.id).length);
  if (curso() && sinAl.length) out.push(`<div class="aviso info"><span>👥 ${sinAl.length === 1 ? 'Un grupo no tiene' : sinAl.length + ' grupos no tienen'} alumnado: ${sinAl.map(g => h(g.nombre)).join(', ')}.</span><button class="btn mini sec" data-href="grupos">Ver grupos</button></div>`);
  return out.join('');
}

export function vSinHorario() {
  return cabecera('Empezar') + avisos() + `
    <div class="card">
      <h2>Configura el curso ${h(cursoId)}</h2>
      <p class="muted">Si tienes el archivo de horario, impórtalo: crea solas tus materias, grupos y clases. Si no, empieza a mano: centro, horas de clase y después cada clase con su horario.</p>
      <div class="fila" style="flex-wrap:wrap">
        ${ST.esPC && ST.estado.permiso === 'granted' ? `<button class="btn" data-act="horarioCarpeta">📂 Cargar horario de la carpeta (config/)</button>` : ''}
        <button class="btn sec" data-act="horarioArchivo">📄 Importar archivo de horario</button>
        <button class="btn sec" data-act="empezarMano">✏️ Empezar a mano, sin archivo</button>
        ${!ST.esPC ? `<button class="btn sec" data-act="traerMovil">⬇ Traer datos del PC (OneDrive)</button>` : ''}
      </div>
    </div>`;
}

export function vHoy() {
  if (!curso()) return vSinHorario();
  const d = fechaVista, f = M.iso(d), dia = M.DIAS[d.getDay()];
  const esHoy = f === M.iso(new Date());
  const ahora = horaMin(new Date());
  const entradas = M.all('horario', x => x.curso === cursoId && x.dia === dia).sort((a, b) => a.franja - b.franja);
  const nav = `<div class="dia-nav"><button class="icono" data-act="dia" data-d="-1" title="Día anterior">◀</button>
    ${esHoy ? '' : '<button class="btn mini sec" data-act="dia" data-d="0">Hoy</button>'}
    <button class="icono" data-act="dia" data-d="1" title="Día siguiente">▶</button></div>`;
  let html = cajaBuscar('solo-movil') + cabecera(fechaLarga(d), nav + `<a class="btn mini sec no-imprimir" href="#stilus" title="Parte de faltas e importación de Stilus">🔄 Stilus</a><a class="btn mini sec no-imprimir" href="#seguimiento" title="Programado frente a real, avisos e histórico">📈 Seguimiento</a>`) + avisos() + AVISOS_HOY.map(fn => { try { return fn(f) || ''; } catch (e) { return ''; } }).join('');
  const nlHoy = CAL.noLectivo(f);
  if (nlHoy && entradas.length) return html + `<div class="card vacio">🎉 Día no lectivo: <b>${h(nlHoy)}</b>.<br><span class="muted small">Calendario escolar del curso ${h(cursoId)}${CAL.PROVISIONAL ? ' (provisional: revísalo en Ajustes)' : ''}.</span><br><br><button class="btn sec" data-act="dia" data-d="1">Ir al siguiente día ▶</button></div>`;
  if (!entradas.length) return html + `<div class="card vacio">🌤️ No tienes clases este día.<br><br><button class="btn sec" data-act="dia" data-d="1">Ir al siguiente día lectivo ▶</button></div>`;

  let siguienteMarcada = false;
  const ultimaFranja = entradas[entradas.length - 1].franja;
  for (const fr of curso().franjas) {
    if (fr.n === 'recreo') { if (entradas.some(e => e.franja < 4) && entradas.some(e => e.franja >= 4)) html += `<div class="franja"><div></div><div class="recreo">Recreo · ${fr.inicio}</div></div>`; continue; }
    if (fr.n > ultimaFranja) break;
    const e = entradas.find(x => x.franja === fr.n);
    if (!e) continue;
    let marca = '';
    if (esHoy && ahora >= fr.inicio && ahora < fr.fin) marca = 'ahora';
    else if (esHoy && ahora < fr.inicio && !siguienteMarcada) { marca = 'siguiente'; siguienteMarcada = true; }
    html += `<div class="franja"><div class="hora"><b>${fr.inicio}</b>${fr.fin}</div>${e.tipo === 'clase' ? tarjetaClase(e, fr, f, marca) : tarjetaOtra(e, fr, f, marca)}</div>`;
  }
  return html;
}

export function tarjetaClase(e, fr, f, marca) {
  const cl = M.get('clases', e.clase); if (!cl) return '<div class="sesion">Clase no encontrada</div>';
  const hoy = buscarSesion(cl.id, f, fr.n);
  const prev = ultimaSesion(cl.id, f, fr.n);
  const al = alumnosClase(cl), nAl = al.length;
  const entregas = tareasPara(cl.id, f);
  return `<div class="sesion ${marca === 'ahora' ? 'ahora' : ''}" style="--c:${colorClase(cl)}">
    <div class="tit">
      <h3>${h(cl.nombre)}</h3><span class="chip">${h(e.aula || cl.aula)}</span><span class="chip">${nAl} al.</span>
      ${marca === 'ahora' ? '<span class="badge-ahora">AHORA</span>' : marca === 'siguiente' ? '<span class="chip">Siguiente</span>' : ''}
      <div class="der"><button class="btn mini ${hoy?.asis ? 'sec' : ''}" data-href="lista/${encodeURIComponent(cl.id)}/${f}/${fr.n}">🙋 Lista</button>
      <button class="btn mini ${hoy?.hecho ? 'sec' : ''}" data-act="sesion" data-clase="${cl.id}" data-fecha="${f}" data-franja="${fr.n}">${hoy?.hecho ? '✏️ Editar' : '✏️ Anotar'}</button>
      <button class="icono" data-href="clase/${encodeURIComponent(cl.id)}" title="Abrir clase">›</button></div>
    </div>
    <div class="recuerdo">
      ${(() => { const cu = CU.curriculoDe(cl.materia), a = CU.avanceDe(cl.id); const u = cu?.unidades?.find(x => x.n === a.actual); return u ? `<div class="small">📚 <b>UD ${u.n}</b> · ${h(u.titulo)}</div>` : ''; })()}
      ${entregas.map(t => `<div class="pend"><b>📌 Entregan hoy:</b> ${br(t.texto)}</div>`).join('')}
      ${hoy?.asis ? `<div class="muted small">🙋 ${resumenAsis(hoy, al)}</div>` : ''}
      ${prev ? `${prev.hecho ? `<div><b>La última vez (${fechaCorta(prev.fecha)}):</b> ${br(prev.hecho)}</div>` : ''}${prev.pendiente ? `<div class="pend"><b>Pendiente:</b> ${br(prev.pendiente)}</div>` : ''}`
             : '<div class="muted">Aún no hay sesiones anotadas en esta clase.</div>'}
      ${hoy?.hecho ? `<div class="hecho-hoy"><b>Hoy:</b> ${br(hoy.hecho)}</div>` : ''}
    </div>
  </div>`;
}

export function tarjetaOtra(e, fr, f) {
  const nota = M.all('notas', n => n.fecha === f && String(n.franja) === String(fr.n))[0];
  return `<div class="sesion otra">
    <div class="tit"><h3>${e.otra === 'GUARDIA' ? '🛡️' : '🗣️'} ${h(e.nombre)}</h3>
      <div class="der"><button class="btn mini sec" data-act="nota" data-fecha="${f}" data-franja="${fr.n}" data-tipo="${h(e.otra)}" data-nombre="${h(e.nombre)}">📝 ${nota ? 'Editar nota' : 'Nota'}</button></div></div>
    ${nota?.texto ? `<div class="recuerdo"><div>${br(nota.texto)}</div></div>` : ''}
  </div>`;
}

// ======================================================================
// Vista: CLASES
// ======================================================================
export function vClases() {
  if (!curso()) return vSinHorario();
  const cs = clasesCurso();
  // grupos sin ninguna clase mía (p. ej., una tutoría en la que no doy materia): también se ven aquí
  const sueltos = gruposCurso().filter(g => !cs.some(c => c.grupos.includes(g.id)));
  return cabecera('Mis clases', `<button class="btn mini" data-act="editarClase">+ Nueva clase</button>`) + `<div class="rejilla">${cs.map(cl => {
    const m = M.get('materias', cl.materia), ses = sesionesDe(cl.id), nAl = cl.grupos.reduce((n, g) => n + alumnosDe(g).length, 0);
    const tut = cl.grupos.some(g => M.get('grupos', g)?.tutoria);
    return `<div class="card clase-card" style="--c:${colorClase(cl)}" data-href="clase/${encodeURIComponent(cl.id)}">
      <h3>${h(cl.nombre)} ${tut ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="muted small">${[m?.etapa, m?.horas ? m.horas + ' h/semana' : '', m?.decreto ? 'Decreto ' + m.decreto : ''].filter(Boolean).map(h).join(' · ')}</div>
      <div class="fila small" style="margin-top:10px"><span>👥 ${nAl} alumnos</span><span>📝 ${ses.length} sesiones</span></div>
      <div class="muted small" style="margin-top:6px">${ses[0] ? 'Última: ' + fechaCorta(ses[0].fecha) : 'Sin sesiones aún'}</div>
    </div>`;
  }).join('')}${sueltos.map(g => `<div class="card clase-card" data-href="grupo/${encodeURIComponent(g.id)}">
      <h3>${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="muted small">Grupo sin clase tuya</div><div class="small" style="margin-top:10px">👥 ${alumnosDe(g.id).length} alumnos</div></div>`).join('')}</div>
    <p class="muted small">Cada clase es una materia con su grupo (o varios, como Arte D+E). El alumnado se edita en la clase › 👥 Alumnado. «+ Nueva clase» crea también el grupo y sus horas en el horario.</p>` + TARJ.pend();
}

// Diario agrupado por meses: el más reciente abierto, los demás plegados
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function porMes(ses, fila) {
  const g = new Map(); for (const s of ses) { const k = s.fecha.slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(s); }
  return [...g.entries()].map(([k, xs], i) => `<details class="diario-mes" ${i === 0 ? 'open' : ''}><summary><b>${MESES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</b> <span class="muted small">· ${xs.length} ${xs.length === 1 ? 'sesión' : 'sesiones'}</span></summary>${xs.map(fila).join('')}</details>`).join('');
}
export function vClase(id) {
  const cl = M.get('clases', id); if (!cl) return cabecera('Clase no encontrada', '', '#clases');
  const TABS = { diario: '📝 Diario', alumnado: '👥 Alumnado', resumen: '📊 Asistencia y actitud', ...(TABS_EXTRA_CLASE || {}) };
  if (!TABS[tabClase]) setTabClase('diario');
  const tabs = `<div class="tabs">${Object.entries(TABS).map(([k, t]) => `<button data-act="tab" data-t="${k}" class="${tabClase === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const varios = cl.grupos.length > 1 && !grupoSel[cl.id];
  const al = alumnosVista(cl);
  const selGrupo = cl.grupos.length > 1 && tabClase !== 'diario' ? `<div class="tabs mini" style="margin:-4px 0 10px">${[['', 'Todos (' + cl.grupos.map(g => M.get('grupos', g)?.nombre.replace(/^.*?(\S+)$/, '$1')).join('+') + ')'], ...cl.grupos.map(g => [g, M.get('grupos', g)?.nombre])].map(([g, t]) => `<button class="${(grupoSel[cl.id] || '') === g ? 'on' : ''}" data-act="grupoVer" data-clase="${cl.id}" data-g="${g}">${h(t)}</button>`).join('')}</div>` : '';
  let cuerpo = '';
  if (tabClase === 'diario') {
    const ses = sesionesDe(cl.id);
    cuerpo = `<div class="card"><div class="fila"><h2>Diario de clase</h2><button class="btn mini no" data-act="sesion" data-clase="${cl.id}" data-fecha="${M.iso(new Date())}" data-franja="">+ Anotar sesión</button></div>
      ${ses.length ? porMes(ses, s => {
        const t = s.tareaId ? M.get('tareas', s.tareaId) : null;
        return `<div class="diario-item">
        <div class="fila"><span class="fecha">${fechaCorta(s.fecha)}${s.franja ? ' · ' + (franjaInfo(s.franja)?.inicio || '') : ''}</span>
        ${s.franja ? `<button class="btn mini sec no" data-href="lista/${encodeURIComponent(cl.id)}/${s.fecha}/${s.franja}">🙋 Lista</button>` : ''}
        <button class="icono no" data-act="sesion" data-clase="${cl.id}" data-fecha="${s.fecha}" data-franja="${s.franja ?? ''}" data-id="${s.id}" title="Editar">✏️</button></div>
        ${s.hecho ? `<div><b>Dado:</b> ${br(s.hecho)}</div>` : ''}
        ${s.pendiente ? `<div><b>Pendiente:</b> ${br(s.pendiente)}</div>` : ''}
        ${t ? `<div><b>📌 Tarea</b> (para el ${fechaCorta(t.entrega)}): ${br(t.texto)}</div>` : ''}
        ${s.obs ? `<div class="muted"><b>Observaciones:</b> ${br(s.obs)}</div>` : ''}
        ${s.asis ? `<div class="muted small">🙋 ${resumenAsis(s, al)}</div>` : ''}
      </div>`; }) : '<div class="vacio">Todavía no hay sesiones anotadas.</div>'}</div>`;
  } else if (tabClase === 'alumnado') {
    cuerpo = `<div class="card"><div class="fila"><h2>Alumnado (${al.length})</h2>${cl.grupos.map(g => `<button class="btn mini sec no" data-href="grupo/${encodeURIComponent(g)}">Editar ${h(M.get('grupos', g)?.nombre)}</button>`).join('')}</div>
      ${al.length ? `<ul class="lista">${al.map((a, i) => `<li class="enlace" data-href="alumno/${encodeURIComponent(a.id)}"><span class="num">${i + 1}</span><span class="nom">${gTag(a, varios)}${h(nombreAl(a))}</span>${a.neae ? '<span class="chip tutor">NEAE</span>' : ''}<span class="muted">›</span></li>`).join('')}</ul>` : '<div class="vacio">Sin alumnado. Añádelo desde el grupo.</div>'}</div>`;
  } else if (tabClase === 'resumen') {
    const filas = al.map(a => ({ a, st: statsAlumno(a.id, cl.id) }));
    const nSes = M.all('sesiones', s => s.clase === cl.id && (s.asis || s.marcas)).length;
    cuerpo = `<div class="card" style="overflow-x:auto"><h2>Asistencia y actitud · ${nSes} sesiones con lista</h2>
      ${al.length ? `<table class="tabla"><thead><tr><th>Alumno/a</th><th title="Faltas">F</th><th title="Retrasos">R</th><th title="Justificadas">J</th><th title="Positivos">👍</th><th title="Negativos">👎</th><th title="Sin tarea">📕</th><th title="Sin material">🎒</th><th>% asist.</th></tr></thead><tbody>
      ${filas.map(({ a, st }) => { const pct = nSes ? Math.round(100 * (nSes - st.F) / nSes) : null;
        return `<tr data-href="alumno/${encodeURIComponent(a.id)}" class="enlace"><td>${gTag(a, varios)}${h(nombreAl(a))}</td>
        <td class="${st.F ? 'n-f' : ''}">${st.F || ''}</td><td class="${st.R ? 'n-r' : ''}">${st.R || ''}</td><td>${st.J || ''}</td><td>${st['+'] || ''}</td><td class="${st['-'] ? 'n-f' : ''}">${st['-'] || ''}</td><td>${st.T || ''}</td><td>${st.M || ''}</td>
        <td class="${pct !== null && pct < 85 ? 'n-f' : ''}">${pct === null ? '—' : pct + ' %'}</td></tr>`; }).join('')}</tbody></table>` : '<div class="vacio">Sin alumnado.</div>'}
      <p class="muted small">En rojo: asistencia por debajo del 85 %. Toca un nombre para ver su ficha.</p></div>`;
    if (nSes) {
      const todos = alumnosClase(cl), conj = cl.grupos.length > 1 ? [...cl.grupos.map(g => [M.get('grupos', g)?.nombre, todos.filter(a => a.grupo === g)]), ['Ambos juntos', todos]] : [[cl.nombre, todos]];
      cuerpo += `<div class="card" style="overflow-x:auto"><h2>📈 Estadísticas de asistencia</h2><table class="tabla"><thead><tr><th class="izq"></th><th>Alumnos</th><th>Faltas</th><th>Retrasos</th><th>% asistencia</th><th>Bajo 85 %</th><th>👍</th><th>👎</th></tr></thead><tbody>
        ${conj.filter(([, a]) => a.length).map(([n, a]) => { const st = a.map(x => statsAlumno(x.id, cl.id)), F = st.reduce((s, x) => s + x.F, 0);
          return `<tr><td><b>${h(n)}</b></td><td>${a.length}</td><td>${F}</td><td>${st.reduce((s, x) => s + x.R, 0)}</td><td><b>${Math.round(100 * (1 - F / (nSes * a.length)))} %</b></td><td>${st.filter(x => (nSes - x.F) / nSes < 0.85).length}</td><td>${st.reduce((s, x) => s + (x['+'] || 0), 0)}</td><td>${st.reduce((s, x) => s + (x['-'] || 0), 0)}</td></tr>`; }).join('')}</tbody></table></div>`;
    }
  } else if (TABS_EXTRA_CLASE?.[tabClase]) {
    cuerpo = RENDER_EXTRA_CLASE[tabClase](cl);
  }
  const gsCl = cl.grupos.map(g => M.get('grupos', g)).filter(Boolean), esTut = gsCl.some(g => g.tutoria);
  const botonesCl = `<button class="btn mini ${esTut ? '' : 'sec'}" data-act="claseTutoria" data-id="${cl.id}" title="Marca o quita este grupo como tu tutoría">${esTut ? '★ Mi tutoría' : '☆ Marcar tutoría'}</button><button class="btn mini sec" data-act="editarClase" data-id="${cl.id}">✏️ Editar clase</button>${cl.tutoriaLectiva ? '' : `<button class="btn mini sec" data-href="dossier/${encodeURIComponent(cl.id)}" title="Programación, criterios, pruebas, resultados, asistencia y diversidad en un documento">📁 Dossier</button>`}`;
  return cabecera(`${h(cl.nombre)}${esTut ? ' <span class="chip tutor">Tutoría</span>' : ''}`, botonesCl, '#clases') + tabs + selGrupo + cuerpo;
}
// Clases con varios grupos (Arte 2.º D + 2.º E): ver uno o todos

// Estadísticas de un conjunto de notas
export function estadNotas(notas) {
  const v = notas.filter(n => n != null);
  if (!v.length) return null;
  const media = v.reduce((a, b) => a + b, 0) / v.length, ap = v.filter(n => EV.aprueba(n)).length;
  const dist = { IN: 0, SU: 0, BI: 0, NT: 0, SB: 0 }; v.forEach(n => dist[EV.CALIF(n)]++);
  return { n: v.length, media, ap, pct: Math.round(100 * ap / v.length), dist, max: Math.max(...v), min: Math.min(...v) };
}
export function tablaEstad(cl, notaDe) {
  const filas = [];
  const fila = (nombre, al) => { const s = estadNotas(al.map(notaDe)); if (!s) return;
    filas.push(`<tr><td><b>${h(nombre)}</b></td><td>${s.n}</td><td class="${clsNota(s.media)}"><b>${fmt(s.media)}</b></td><td>${s.ap} <span class="muted">(${s.pct} %)</span></td>
      ${Object.entries(s.dist).map(([k, x]) => `<td>${x || ''}</td>`).join('')}<td>${fmt(s.max)}</td><td>${fmt(s.min)}</td></tr>`); };
  const todos = alumnosClase(cl);
  if (cl.grupos.length > 1) { cl.grupos.forEach(g => fila(M.get('grupos', g)?.nombre, todos.filter(a => a.grupo === g))); fila('Ambos juntos', todos); }
  else fila(cl.nombre, todos);
  if (!filas.length) return '';
  return `<div class="card" style="overflow-x:auto"><h2>📈 Estadísticas</h2><table class="tabla"><thead><tr><th class="izq"></th><th title="Alumnado con nota">Con nota</th><th>Media</th><th>Aprobados</th><th>IN</th><th>SU</th><th>BI</th><th>NT</th><th>SB</th><th>Máx.</th><th>Mín.</th></tr></thead><tbody>${filas.join('')}</tbody></table></div>`;
}
// Las fases siguientes añaden pestañas a la clase aquí.
export const TABS_EXTRA_CLASE = { notas: '🎯 Notas', prog: '📚 Programación' };
export const RENDER_EXTRA_CLASE = { notas: vNotas, prog: vProgramacion };

// ======================================================================
// Vista: PASAR LISTA (una sesión)
// ======================================================================
export let selLista = false;   // modo «varios a la vez» del pase de lista
export function vLista(claseId, fecha, franja) {
  const cl = M.get('clases', claseId); if (!cl) return cabecera('Clase no encontrada', '', '#hoy');
  const s = buscarSesion(claseId, fecha, franja) || {};
  const al = [...alumnosClase(cl)].sort((x, y) => (x.noAcude ? 1 : 0) - (y.noAcude ? 1 : 0)), varios = cl.grupos.length > 1;
  const fr = franjaInfo(franja);
  // los que no acuden nunca: falta puesta aunque la lista aún no se haya guardado
  const estado = a => s.asis?.[a.id] ?? (a.noAcude && !(s.okNoAcude || []).includes(a.id) ? 'F' : '');
  const filas = al.map(a => {
    const e = estado(a), ms = s.marcas?.[a.id] || [];
    return `<li class="al-fila ${e ? 'est-' + ESTADOS[e].cls : ''} ${a.noAcude ? 'no-acude' : ''}">
      ${selLista ? `<label class="sel-chk"><input type="checkbox" class="sel-al" value="${a.id}" aria-label="Marcar a ${h(nombreAl(a))}"></label>` : ''}
      <span class="nom" data-href="alumno/${encodeURIComponent(a.id)}">${gTag(a, varios)}${h(nombreAl(a))}${a.neae ? ' <span class="chip tutor">NEAE</span>' : ''}${a.noAcude ? ' <span class="chip alerta" title="No acude nunca a clase: se le pone falta al pasar lista">🚫 No acude</span>' : ''}</span>
      <span class="botones">
        ${Object.keys(ESTADOS).map(k => `<button class="b-est b-${ESTADOS[k].cls} ${e === k ? 'on' : ''}" data-act="asis" data-al="${a.id}" data-k="${k}" title="${ESTADOS[k].txt}" aria-label="${ESTADOS[k].txt}: ${h(nombreAl(a))}" aria-pressed="${e === k}">${k}</button>`).join('')}
        ${e === 'R' ? `<input type="number" class="min-ret" data-al="${a.id}" min="1" max="60" inputmode="numeric" placeholder="min" title="Minutos de retraso (opcional)" aria-label="Minutos de retraso de ${h(nombreAl(a))}" value="${s.retrasos?.[a.id] ?? ''}">` : ''}
        <span class="sep"></span>
        ${Object.entries(MARCAS).map(([k, m]) => `<button class="b-marca ${ms.includes(k) ? 'on' : ''}" data-act="marca" data-al="${a.id}" data-k="${k}" title="${m.txt}" aria-label="${m.txt}: ${h(nombreAl(a))}" aria-pressed="${ms.includes(k)}">${m.ico}</button>`).join('')}
        ${(n => `<button class="b-marca b-inc ${n ? 'on' : ''}" data-act="incLista" data-al="${a.id}" title="Incidencia de convivencia${n ? ' (' + n + ' en esta clase)' : ''}" aria-label="Incidencia de convivencia: ${h(nombreAl(a))}${n ? ', ' + n + ' anotadas' : ''}">⚠️${n > 1 ? n : ''}</button>`)(INC.deHoy(a.id, cl.id, fecha, franja).length)}
      </span></li>`;
  }).join('');
  const ctx = `data-clase="${cl.id}" data-fecha="${fecha}" data-franja="${franja}"`;
  const barra = selLista ? `<div class="card barra-varios no-imprimir"><div class="fila" style="flex-wrap:wrap;gap:6px"><b>Marcados:</b>
      <button class="btn mini sec" data-act="selTodos" data-v="1">Todos</button><button class="btn mini sec" data-act="selTodos" data-v="0">Ninguno</button>
      <span class="sep"></span>${Object.keys(ESTADOS).map(k => `<button class="b-est b-${ESTADOS[k].cls}" data-act="asisVarios" data-k="${k}" title="${ESTADOS[k].txt} a los marcados" aria-label="${ESTADOS[k].txt} a los marcados">${k}</button>`).join('')}
      ${Object.entries(MARCAS).map(([k, m]) => `<button class="b-marca" data-act="marcaVarios" data-k="${k}" title="${m.txt} a los marcados" aria-label="${m.txt} a los marcados">${m.ico}</button>`).join('')}
      <button class="btn mini sec" data-act="asisVarios" data-k="" title="Quitar falta, retraso o justificada a los marcados">✓ Presentes</button></div>
      <p class="muted small">Marca las casillas y pulsa F, R, J o una actitud: se aplica a todos los marcados a la vez.</p></div>` : '';
  return cabecera(`🙋 ${h(cl.corto || cl.nombre)}`, '', '#hoy') + `
    <div class="card lista-cab" ${ctx}>
      <div class="fila" style="flex-wrap:wrap"><span><b>${fechaLarga(M.deIso(fecha))}</b>${fr ? ' · ' + fr.inicio : ''}</span>
        <button class="btn mini sec no" data-act="todosPresentes" ${ctx}>Todos presentes</button>
        <button class="btn mini sec no ${selLista ? 'on' : ''}" data-act="selLista">☑️ Varios a la vez</button>
        <button class="btn mini no" data-act="sesion" ${ctx}>✏️ Anotar sesión</button></div>
      <p class="small" id="resumen-lista">${al.length ? (resumenAsis({ ...s, asis: Object.fromEntries(al.map(a => [a.id, estado(a)]).filter(x => x[1])) }, al) || `${al.length} presentes`) : 'Sin alumnado en esta clase.'}</p>
      <p class="muted small">Toca <b>F</b> falta · <b>R</b> retraso (puedes anotar los minutos) · <b>J</b> justificada. Sin marcar = presente. 👍 positivo · 👎 negativo · 📕 sin tarea · 🎒 sin material. <b>⚠️</b> incidencia de convivencia. Para varios alumnos a la vez: <b>☑️ Varios a la vez</b>. Para un alumno varios días: su ficha › <b>📅 Faltas de varios días</b>.</p>
    </div>${barra}
    <div class="card"><ul class="lista lista-asis" ${ctx}>${filas}</ul></div>`;
}

export function guardarSesionLista(ds, fn) {
  const s = buscarSesion(ds.clase, ds.fecha, ds.franja) || { clase: ds.clase, fecha: ds.fecha, franja: Number(ds.franja) || ds.franja, hecho: '', pendiente: '', obs: '' };
  const n = { ...s, asis: { ...(s.asis || {}) }, marcas: { ...(s.marcas || {}) } };
  fn(n);
  // quien no acude nunca lleva falta salvo que se le haya quitado a mano en esta sesión
  for (const a of alumnosClase(M.get("clases", ds.clase) || { grupos: [] })) if (a.noAcude && !(a.id in n.asis) && !(n.okNoAcude || []).includes(a.id)) n.asis[a.id] = "F";
  M.put('sesiones', n);
  pintar();   // repinta sin mover el scroll
}

// ======================================================================
// Vista: FICHA DEL ALUMNO
// ======================================================================
export function vAlumno(id) {
  const a = M.get('alumnos', id); if (!a) return cabecera('Alumno no encontrado', '', '#clases');
  const g = M.get('grupos', a.grupo);
  const cls = clasesDeAlumno(a);
  const eventos = [];
  for (const cl of cls) for (const s of M.all('sesiones', s => s.clase === cl.id)) {
    const e = s.asis?.[a.id], ms = s.marcas?.[a.id] || [];
    if (e || ms.length) eventos.push({ f: s.fecha, fr: s.franja, cl, e, ms, min: e === 'R' ? s.retrasos?.[a.id] : null });
  }
  eventos.sort((x, y) => (y.f + y.fr).localeCompare(x.f + x.fr));
  return cabecera(h(nombreAl(a)), `<button class="btn mini sec" data-act="alumno" data-grupo="${a.grupo}" data-id="${a.id}">✏️ Editar</button><button class="btn mini sec" data-act="faltasVariosDias" data-al="${a.id}" title="Poner falta, retraso o justificada en todas sus clases de un periodo">📅 Faltas de varios días</button>`, `#grupo/${encodeURIComponent(a.grupo)}`) + `
    <div class="card"><div class="fila" style="flex-wrap:wrap"><span><b>${h(g?.nombre)}</b> ${g?.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''} ${a.neae ? '<span class="chip tutor">NEAE</span>' : ''} ${a.noAcude ? '<span class="chip alerta">🚫 No acude</span>' : ''} ${a.ficticio ? '<span class="chip ficticio">ficticio</span>' : ''}</span></div>
      ${a.obs ? `<p class="small">${br(a.obs)}</p>` : ''}</div>
    ${fichaPiezas(a)}
    <div class="card" style="overflow-x:auto"><h2>Asistencia y actitud por materia</h2>
      <table class="tabla"><thead><tr><th>Materia</th><th>F</th><th>R</th><th>J</th><th>👍</th><th>👎</th><th>📕</th><th>🎒</th></tr></thead><tbody>
      ${cls.map(cl => { const st = statsAlumno(a.id, cl.id); return `<tr><td><span class="punto" style="background:${colorClase(cl)}"></span>${h(M.get('materias', cl.materia)?.nombre)}</td><td class="${st.F ? 'n-f' : ''}">${st.F}</td><td>${st.R}</td><td>${st.J}</td><td>${st['+']}</td><td class="${st['-'] ? 'n-f' : ''}">${st['-']}</td><td>${st.T}</td><td>${st.M}</td></tr>`; }).join('')}
      </tbody></table></div>
    <div class="card"><h2>Historial</h2>
      ${eventos.length ? `<ul class="lista">${eventos.slice(0, 60).map(ev => `<li><span class="small" style="width:92px">${fechaCorta(ev.f)}</span><span class="nom small"><span class="punto" style="background:${colorClase(ev.cl)}"></span>${h(ev.cl.corto || ev.cl.nombre)}</span>
        ${ev.e ? `<span class="chip est-${ESTADOS[ev.e].cls}">${ESTADOS[ev.e].txt}${ev.min ? ' ' + ev.min + ' min' : ''}</span>` : ''}${ev.ms.map(m => `<span title="${MARCAS[m].txt}">${MARCAS[m].ico}</span>`).join('')}</li>`).join('')}</ul>` : '<div class="vacio">Sin faltas ni anotaciones.</div>'}
    </div>`;
}
// Las fases siguientes (notas, tutoría) añaden bloques a la ficha aquí.
export const FICHA_EXTRA = [fichaNotas];
fichaNotas.pestana = '📝 Notas';
// Notas, criterios y evolución van juntos en una tarjeta con pestañas; lo demás (tutoría) va aparte
export let tabFicha = '';
export function fichaPiezas(a) {
  const ps = FICHA_EXTRA.filter(fn => !(ocultoRev() && fn.confidencial)).map(fn => ({ t: fn.pestana, html: fn(a) })).filter(x => x.html), con = ps.filter(x => x.t);
  if (!con.find(x => x.t === tabFicha)) tabFicha = con[0]?.t || '';
  const tabs = con.length > 1 ? `<div class="tabs no-imprimir">${con.map(x => `<button class="${x.t === tabFicha ? 'on' : ''}" data-act="tabFicha" data-t="${h(x.t)}">${x.t}</button>`).join('')}</div>` : '';
  return tabs + (con.find(x => x.t === tabFicha)?.html || '') + ps.filter(x => !x.t).map(x => x.html).join('');
}
export const TARJ = { paq: () => '', pend: () => '', priv: () => '' };   // las ponen paquetes.js, docente.js y privacidad.js

// ======================================================================
// Vista: GRUPOS
// ======================================================================
export function vGrupos() {
  if (!curso()) return vSinHorario();
  return cabecera('Grupos') + `<div class="rejilla">${gruposCurso().map(g => {
    const n = alumnosDe(g.id).length, cls = clasesCurso().filter(c => c.grupos.includes(g.id));
    return `<div class="card clase-card" data-href="grupo/${encodeURIComponent(g.id)}">
      <h3>${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}</h3>
      <div class="small">👥 ${n} alumnos</div>
      <div class="muted small" style="margin-top:6px">${cls.map(c => h(M.get('materias', c.materia)?.nombre)).join(' · ')}</div>
    </div>`;
  }).join('')}</div>`;
}

export function vGrupo(id) {
  const g = M.get('grupos', id); if (!g) return cabecera('Grupo no encontrado', '', '#clases');
  const al = alumnosDe(g.id);
  const extra = `<button class="btn mini sec" data-act="tutoria" data-id="${g.id}">${g.tutoria ? '★ Soy tutor' : '☆ Marcar tutoría'}</button>`;
  return cabecera(`${h(g.nombre)} ${g.tutoria ? '<span class="chip tutor">Tutoría</span>' : ''}`, extra, '#clases') + `
    <div class="card">
      <div class="fila" style="flex-wrap:wrap"><h2>Alumnado (${al.length})</h2>
        <button class="btn mini no" data-act="alumno" data-grupo="${g.id}">+ Añadir</button>
        <button class="btn mini sec no" data-act="pegar" data-grupo="${g.id}">📋 Pegar lista</button>
        ${al.length ? '' : `<button class="btn mini sec no" data-act="ficticio" data-grupo="${g.id}">🧪 Alumnado ficticio</button>`}
      </div>
      ${al.length ? `<ul class="lista">${al.map((a, i) => `<li><span class="num">${i + 1}</span>
        <span class="nom enlace" data-href="alumno/${encodeURIComponent(a.id)}">${h(nombreAl(a))}</span>
        ${a.neae ? '<span class="chip tutor">NEAE</span>' : ''}${a.ficticio ? '<span class="chip ficticio">ficticio</span>' : ''}
        <button class="icono" data-act="alumno" data-grupo="${g.id}" data-id="${a.id}" title="Editar">✏️</button></li>`).join('')}</ul>`
        : '<div class="vacio">Sin alumnado. Añádelo uno a uno, pega la lista, o usa alumnado ficticio para probar.</div>'}
      ${al.some(a => a.ficticio) ? `<button class="btn mini peligro" data-act="borrarFicticio" data-grupo="${g.id}">Borrar alumnado ficticio</button>` : ''}
    </div>`;
}

// ======================================================================
// Vista: HORARIO
// ======================================================================
export function vHorario() {
  if (!curso()) return vSinHorario();
  const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
  const hor = M.all('horario', x => x.curso === cursoId);
  let filas = '';
  for (const fr of curso().franjas) {
    if (fr.n === 'recreo') { filas += `<tr><td class="h">${fr.inicio}</td><td colspan="5" class="ot" style="height:auto;text-align:center">Recreo</td></tr>`; continue; }
    if (!hor.some(e => e.franja === fr.n) && fr.n > 6) continue;
    filas += `<tr><td class="h">${fr.inicio}</td>${dias.map(d => {
      const e = hor.find(x => x.dia === d && x.franja === fr.n);
      if (!e) return '<td class="vacia"></td>';
      if (e.tipo === 'otra') return `<td class="ot">${h(e.nombre)}</td>`;
      const cl = M.get('clases', e.clase);
      return `<td class="cl" style="--c:${colorClase(cl)}">${h(cl?.corto || cl?.nombre)}<span class="aula-h">${h(e.aula)}</span></td>`;
    }).join('')}</tr>`;
  }
  const leyenda = M.all('materias', m => m.curso === cursoId).map(m => `<span class="chip" style="background:${m.color};color:#fff">${h(m.nombre)}</span>`).join(' ');
  return cabecera(`Horario ${h(cursoId)}`, `<button class="btn mini" data-href="curso">🗓️ Curso completo</button>`) + `<div class="card" style="overflow-x:auto">
    <table class="semana"><thead><tr><th class="h"></th>${dias.map(d => `<th>${M.DIAS_TXT[d]}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">${leyenda}</div></div>`;
}


// ---------- Acciones (data-act) ----------
export const ACC_VISTAS = {
  ayuda() { const v = vistaActual(), t = document.querySelector('#vista h1')?.innerText || ''; modal(`<h2>❓ ${h(t)}</h2><ul class="guia">${AYUDA[v].map(x => `<li>${h(x)}</li>`).join('')}</ul><p class="small muted">Atajos: ${ATAJOS.map(h).join(' · ')}. En cada pantalla: ⬇ PDF para descargar o imprimir.</p><div class="acciones"><button class="btn" value="ok">Entendido</button></div>`); },
  async dia({ d }) {
    if (d === '0') setFechaVista(new Date());
    else { const paso = Number(d); do { setFechaVista(new Date(fechaVista.getFullYear(), fechaVista.getMonth(), fechaVista.getDate() + paso)); } while ([0, 6].includes(fechaVista.getDay())); }
    router();
  },
  tab({ t }) { setTabClase(t); router(); },

  asis(ds) {
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { if (s.asis[ds.al] === ds.k || (!s.asis[ds.al] && ds.k === 'F' && M.get('alumnos', ds.al)?.noAcude && !(s.okNoAcude || []).includes(ds.al))) { delete s.asis[ds.al]; if (M.get('alumnos', ds.al)?.noAcude) s.okNoAcude = [...new Set([...(s.okNoAcude || []), ds.al])]; } else { s.asis[ds.al] = ds.k; if (s.okNoAcude) s.okNoAcude = s.okNoAcude.filter(x => x !== ds.al); } });
  },
  marca(ds) {
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => {
      const l = new Set(s.marcas[ds.al] || []);
      l.has(ds.k) ? l.delete(ds.k) : l.add(ds.k);
      if (l.size) s.marcas[ds.al] = [...l]; else delete s.marcas[ds.al];
    });
  },
  tabFicha({ t }) { tabFicha = t; pintar(); },
  todosPresentes(ds) { guardarSesionLista(ds, s => { s.asis = {}; }); toast('Todos presentes.'); },
  selLista() { selLista = !selLista; pintar(); },
  selTodos({ v }) { document.querySelectorAll('.sel-al').forEach(c => { c.checked = v === '1'; }); },
  asisVarios({ k }) {
    const ids = [...document.querySelectorAll('.sel-al:checked')].map(c => c.value); if (!ids.length) return toast('Marca primero las casillas de los alumnos.');
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { for (const id of ids) { if (k) s.asis[id] = k; else { delete s.asis[id]; if (M.get('alumnos', id)?.noAcude) s.okNoAcude = [...new Set([...(s.okNoAcude || []), id])]; } } });
    toast(`${k ? ESTADOS[k].txt : 'Presente'} para ${ids.length} ${ids.length === 1 ? 'alumno' : 'alumnos'}.`);
  },
  marcaVarios({ k }) {
    const ids = [...document.querySelectorAll('.sel-al:checked')].map(c => c.value); if (!ids.length) return toast('Marca primero las casillas de los alumnos.');
    const c = $('.lista-asis').dataset;
    guardarSesionLista(c, s => { for (const id of ids) s.marcas[id] = [...new Set([...(s.marcas[id] || []), k])]; });
    toast(`${MARCAS[k].txt} para ${ids.length} ${ids.length === 1 ? 'alumno' : 'alumnos'}.`);
  },
  // Faltas de un alumno en un periodo: se ponen en todas sus clases conmigo según el horario (salta los días no lectivos)
  async faltasVariosDias({ al }) {
    const a = M.get('alumnos', al), cls = clasesDeAlumno(a);
    const r = await modal(`<h2>📅 Faltas de varios días</h2><p class="small">${h(nombreAl(a))}</p>
      <div class="fila"><div><label class="campo">Desde</label><input type="date" name="desde" required value="${M.iso(new Date())}"></div><div><label class="campo">Hasta</label><input type="date" name="hasta" required value="${M.iso(new Date())}"></div>
        <div style="flex:1"><label class="campo">Tipo</label><select name="k">${Object.entries(ESTADOS).map(([k, e]) => `<option value="${k}">${k} · ${e.txt}</option>`).join('')}<option value="">Quitar (presente)</option></select></div></div>
      <label class="campo">Materias</label>${cls.map(c => `<label class="check"><input type="checkbox" name="cl_${h(c.id)}" checked> ${h(M.get('materias', c.materia)?.nombre || c.nombre)}</label>`).join('')}
      <label class="check"><input type="checkbox" name="pisar"> Cambiar también las que ya tienen otra anotación (p. ej., F → J al justificar)</label>
      ${botonesModal('Aplicar')}`);
    if (!r) return;
    if (r.hasta < r.desde) return toast('La fecha final es anterior a la inicial.');
    let n = 0;
    for (const cl of cls.filter(c => r['cl_' + c.id])) {
      const fr = M.all('horario', x => x.curso === cursoId && x.clase === cl.id);
      for (let d = M.deIso(r.desde); M.iso(d) <= r.hasta; d.setDate(d.getDate() + 1)) {
        const f = M.iso(d); if (CAL.noLectivo(f)) continue;
        for (const x of fr.filter(x => x.dia === M.DIAS[d.getDay()])) {
          const s = buscarSesion(cl.id, f, x.franja) || { clase: cl.id, fecha: f, franja: x.franja, hecho: '', pendiente: '', obs: '' };
          const asis = { ...(s.asis || {}) };
          if (asis[al] && !r.pisar && asis[al] !== r.k) continue;
          if (r.k) asis[al] = r.k; else delete asis[al];
          M.put('sesiones', { ...s, asis, marcas: { ...(s.marcas || {}) } }, { silencioso: true }); n++;
        }
      }
    }
    M.tocar(); toast(n ? `${r.k ? ESTADOS[r.k].txt : 'Presente'} en ${n} ${n === 1 ? 'clase' : 'clases'}.` : 'No hay clases tuyas en esas fechas.', 4000); pintar();
  },
  // Marca como «no acude» a quien tiene NP en alguna prueba de la clase y rellena las faltas de las listas ya pasadas
  async noAcudeNP({ clase }) {
    const cl = M.get('clases', clase), al = alumnosClase(cl);
    const pr = M.all('pruebas', p => p.clase === cl.id);
    const np = al.filter(a => !a.noAcude && pr.some(p => EV.calif(p.id, a.id)?.np));
    if (!np.length) return toast(al.some(a => a.noAcude) ? 'Los alumnos con NP ya están marcados como «no acude».' : 'No hay alumnos con NP en esta clase.', 4000);
    const r = await modal(`<h2>🚫 Alumnos con NP</h2><p class="small">Marca a quién quieres poner como <b>«no acude nunca a clase»</b>. Desde ahora llevarán falta en cada lista, y también en las listas ya pasadas en las que no tengan nada anotado.</p>
      ${np.map(a => `<label class="check"><input type="checkbox" name="a_${a.id}" checked> ${h(nombreAl(a))}</label>`).join('')}${botonesModal('Marcar')}`);
    if (!r) return;
    const ids = np.filter(a => r['a_' + a.id]).map(a => a.id); let n = 0;
    for (const id of ids) M.put('alumnos', { ...M.get('alumnos', id), noAcude: true }, { silencioso: true });
    for (const s of M.all('sesiones', s => s.clase === cl.id && (s.asis || s.marcas))) {
      const add = ids.filter(id => !s.asis?.[id]); if (!add.length) continue;
      M.put('sesiones', { ...s, asis: { ...(s.asis || {}), ...Object.fromEntries(add.map(id => [id, 'F'])) } }, { silencioso: true }); n += add.length;
    }
    M.tocar(); toast(`${ids.length} ${ids.length === 1 ? 'alumno marcado' : 'alumnos marcados'} como «no acude»${n ? ` · ${n} faltas añadidas a listas pasadas` : ''}.`, 5000); pintar();
  },

  async sesion({ clase, fecha, franja, id }) {
    const cl = M.get('clases', clase);
    let s = id ? M.get('sesiones', id) : buscarSesion(clase, fecha, franja);
    const prev = ultimaSesion(clase, fecha, franja || 99);
    const tarea = s?.tareaId ? M.get('tareas', s.tareaId) : null;
    const proxima = siguienteClase(clase, fecha);
    const cur = CU.curriculoDe(cl?.materia);
    const udSel = s?.unidad ?? CU.avanceDe(clase).actual ?? prev?.unidad ?? '';
    const r = await modal(`<h2>${h(cl?.nombre)}</h2>
      <p class="muted small">${fechaLarga(M.deIso(fecha))}${franja ? ' · ' + (franjaInfo(franja)?.inicio || '') : ''}</p>
      ${prev?.pendiente && !s ? `<div class="aviso info small">Pendiente de la última vez: ${br(prev.pendiente)}</div>` : ''}
      ${!franja ? `<label class="campo">Fecha</label><input type="date" name="fecha" value="${fecha}" required>` : ''}
      ${cur?.unidades?.length ? `<label class="campo">📚 Unidad</label><select name="unidad"><option value="">—</option>${cur.unidades.map(u => `<option value="${u.n}" ${String(udSel) === String(u.n) ? 'selected' : ''}>${u.n}. ${h(u.titulo)}</option>`).join('')}</select>` : ''}
      <label class="campo">Qué se ha dado ${dictarBtn('hecho')}</label><textarea name="hecho" placeholder="Contenidos, actividades, tareas mandadas…">${h(s?.hecho)}</textarea>
      <label class="campo">Pendiente para la próxima ${dictarBtn('pendiente')}</label><textarea name="pendiente" placeholder="Lo que falta por dar, tareas que revisar…">${h(s?.pendiente)}</textarea>
      <label class="campo">📌 Tarea mandada ${dictarBtn('tarea')}</label><textarea name="tarea" style="min-height:56px" placeholder="Ejercicios, lectura, trabajo… (opcional)">${h(tarea?.texto)}</textarea>
      <div class="fila"><label class="campo no" style="margin:6px 0">Para el día</label><input type="date" name="entrega" value="${h(tarea?.entrega || proxima || '')}"></div>
      <label class="campo">Observaciones ${dictarBtn('obs')}</label><textarea name="obs" placeholder="Incidencias, clima del aula…">${h(s?.obs)}</textarea>
      ${botonesModal('Guardar', s ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') { if (confirm('¿Borrar esta sesión (también su lista)?')) { if (s.tareaId) M.borrar('tareas', s.tareaId); M.borrar('sesiones', s.id); toast('Sesión borrada.'); } return pintar(); }
    const f = r.fecha || fecha;
    let fr = franja;
    if (!fr) { const dia = M.DIAS[M.deIso(f).getDay()]; fr = M.all('horario', x => x.curso === cursoId && x.dia === dia && x.clase === clase)[0]?.franja ?? ''; }
    if (!s && !id) s = buscarSesion(clase, f, fr);
    const ses = { ...(s || {}), clase, fecha: f, franja: fr, hecho: r.hecho.trim(), pendiente: r.pendiente.trim(), obs: r.obs.trim() };
    if ('unidad' in r) {
      ses.unidad = r.unidad === '' ? null : Number(r.unidad);
      const av = CU.avanceDe(clase);
      if (ses.unidad != null && av.actual !== ses.unidad && !(av.hechas || []).includes(ses.unidad)) CU.marcarUnidad(clase, ses.unidad, 'actual');
    }
    if (!ses.id) ses.id = M.uid();
    if (r.tarea.trim()) {
      const t = M.put('tareas', { ...(tarea || {}), clase, sesion: ses.id, texto: r.tarea.trim(), mandada: f, entrega: r.entrega || f }, { silencioso: true });
      ses.tareaId = t.id;
    } else if (tarea) { M.borrar('tareas', tarea.id); delete ses.tareaId; }
    M.put('sesiones', ses);
    toast('Sesión guardada.'); pintar();
  },

  async nota({ fecha, franja, tipo, nombre }) {
    const n = M.all('notas', x => x.fecha === fecha && String(x.franja) === String(franja))[0];
    const r = await modal(`<h2>${h(nombre)}</h2><p class="muted small">${fechaLarga(M.deIso(fecha))}</p>
      <label class="campo">${tipo === 'GUARDIA' ? 'Grupo cubierto, incidencias…' : 'Acuerdos, temas tratados…'} ${dictarBtn('texto')}</label>
      <textarea name="texto">${h(n?.texto)}</textarea>${botonesModal()}`);
    if (!r) return;
    M.put('notas', { ...(n || {}), fecha, franja, tipo, texto: r.texto.trim() }); router();
  },

  async alumno({ grupo, id }) {
    const a = id ? M.get('alumnos', id) : null;
    const r = await modal(`<h2>${a ? 'Editar alumno/a' : 'Nuevo alumno/a'}</h2>
      <label class="campo">Apellidos</label><input type="text" name="apellidos" value="${h(a?.apellidos)}" required autocomplete="off">
      <label class="campo">Nombre</label><input type="text" name="nombre" value="${h(a?.nombre)}" required autocomplete="off">
      <label class="campo"><input type="checkbox" name="neae" ${a?.neae ? 'checked' : ''}> Necesidades específicas de apoyo educativo (NEAE)</label>
      <label class="campo"><input type="checkbox" name="noAcude" ${a?.noAcude ? 'checked' : ''}> 🚫 No acude nunca a clase (absentismo): se le pone falta al pasar lista</label>
      ${(() => { const cls = clasesCurso().filter(c => c.grupos.includes(grupo)); return cls.length ? `<label class="campo">Materias que le doy</label>${cls.map(c => `<label class="check"><input type="checkbox" name="cursa_${h(c.id)}" ${!a || cursa(a, c) ? 'checked' : ''}> ${h(M.get('materias', c.materia)?.nombre || c.nombre)}</label>`).join(' ')}<p class="muted small">Desmarca si es de tu grupo (p. ej. tutoria) pero no cursa tu materia: no saldra en esa clase.</p>` : ''; })()}
      <label class="campo">Observaciones de aula</label><textarea name="obs" placeholder="Medidas de atención a la diversidad, ubicación en el aula…">${h(a?.obs)}</textarea>
      ${botonesModal('Guardar', a ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') { if (confirm(`¿Borrar a ${a.nombre} ${a.apellidos}?`)) M.borrar('alumnos', a.id); return router(); }
    M.put('alumnos', { ...(a || {}), grupo, apellidos: r.apellidos.trim(), nombre: r.nombre.trim(), neae: r.neae, noAcude: !!r.noAcude, obs: r.obs.trim(), noCursa: clasesCurso().filter(c => c.grupos.includes(grupo) && !r['cursa_' + c.id]).map(c => c.id), ficticio: false });
    router();
  },

  async pegar({ grupo }) {
    const r = await modal(`<h2>Pegar lista</h2>
      <p class="muted small">Una persona por línea, con el formato <b>Apellidos, Nombre</b> (como en las listas del centro). Puedes copiarla de una hoja de cálculo.</p>
      <textarea name="lista" style="min-height:220px" placeholder="García López, Lucía&#10;Martín Sanz, Hugo"></textarea>${botonesModal('Añadir')}`);
    if (!r) return;
    let n = 0;
    for (const lin of r.lista.split(/\r?\n/).map(l => l.replace(/\t/g, ' ').trim()).filter(Boolean)) {
      const [ap, no] = lin.includes(',') ? lin.split(',').map(x => x.trim()) : ['', lin];
      M.put('alumnos', { grupo, apellidos: ap, nombre: no }, { silencioso: true }); n++;
    }
    M.tocar(); toast(`Añadidos ${n} alumnos.`); router();
  },
  ficticio({ grupo }) { alumnadoFicticio(grupo); M.tocar(); toast('Alumnado ficticio creado (para pruebas).'); router(); },
  borrarFicticio({ grupo }) {
    if (!confirm('¿Borrar todo el alumnado ficticio de este grupo?')) return;
    alumnosDe(grupo).filter(a => a.ficticio).forEach(a => { M.S.col.alumnos[a.id] = { id: a.id, del: true, mod: Date.now() }; });
    M.tocar(); router();
  },
  tutoria({ id }) { const g = M.get('grupos', id); M.put('grupos', { ...g, tutoria: !g.tutoria }); router(); },
  // Tutoría desde la clase. En la ESO se ofrece crear la hora lectiva de tutoría con el grupo.
  async claseTutoria({ id }) {
    const cl = M.get('clases', id); let gs = cl.grupos.map(g => M.get('grupos', g)).filter(Boolean);
    if (gs.length > 1) {
      const r = await modal(`<h2>🎓 ¿De qué grupo eres tutor?</h2>${gs.map(g => `<label class="check"><input type="radio" name="g" value="${g.id}" ${g.tutoria ? 'checked' : ''} required> ${h(g.nombre)}</label>`).join('')}
        <label class="check"><input type="radio" name="g" value=""> De ninguno</label>${botonesModal('Guardar')}`);
      if (!r) return; for (const g of gs) M.put('grupos', { ...g, tutoria: g.id === r.g }, { silencioso: true }); M.tocar(); gs = gs.filter(g => g.id === r.g);
    } else { const g = gs[0]; if (!g) return; M.put('grupos', { ...g, tutoria: !g.tutoria }); gs = g.tutoria ? [] : [g]; }
    router();
    const g = gs[0]; if (!g) return toast('Ya no figura como tu tutoría.');
    toast(`🎓 ${g.nombre}: tu tutoría. Tienes su apartado en 🎓 Tutoría.`, 4000);
  },
  // Crear o editar una clase: materia, grupo(s), horas del horario y aula. Sirve para el curso que viene.
  async editarClase({ id, tutoria }) {
    const cl = id ? M.get('clases', id) : null, c = cursoId;
    if (!curso()) return toast('Crea primero el curso en Ajustes o importa el horario.');
    const mats = M.all('materias', m => m.curso === c && m.codigo !== 'TUT');
    const gs = gruposCurso(), hor = M.all('horario', x => x.curso === c);
    const dias = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'];
    const franjas = (curso().franjas || []).filter(f => f.n !== 'recreo');
    const esTut = cl ? !!cl.tutoriaLectiva : !!tutoria;
    const selG = cl ? cl.grupos : tutoria ? [tutoria] : [];
    const celda = (d, f) => {
      const e = hor.find(x => x.dia === d && x.franja === f.n), mia = cl && e?.clase === cl.id;
      const ocup = e && !mia ? (e.tipo === 'otra' ? e.nombre : M.get('clases', e.clase)?.corto || 'ocupada') : '';
      return `<td><label class="hcel ${ocup ? 'ocup' : ''}" title="${h(ocup)}"><input type="checkbox" name="h_${d}_${f.n}" ${mia ? 'checked' : ''} ${ocup ? 'disabled' : ''}>${ocup ? `<small>${h(ocup)}</small>` : ''}</label></td>`;
    };
    const r = await modal(`<h2>${cl ? '✏️ Editar clase' : esTut ? '🎓 Hora lectiva de tutoría' : '+ Nueva clase'}</h2>
      ${esTut ? '<input type="hidden" name="materia" value="TUT">' : `<label class="campo">Materia</label><select name="materia" required>${mats.map(m => `<option value="${m.id}" ${cl?.materia === m.id ? 'selected' : ''}>${h(m.nombre)}</option>`).join('')}<option value="TUT">Tutoría (hora lectiva con el grupo)</option><option value="nueva" ${mats.length || cl ? '' : 'selected'}>Otra materia (nueva)…</option></select>
      <input type="text" name="materiaNueva" placeholder="Nombre de la materia nueva (p. ej., Geografía 2º Bach)" autocomplete="off">
      <div class="fila"><div style="flex:1"><label class="campo">Etapa</label><select name="etapa"><option>ESO</option><option>Bachillerato</option></select></div><div style="flex:1"><label class="campo">Horas/semana</label><input type="number" name="horas" min="1" max="8" value="3"></div></div>`}
      <label class="campo">Grupo o grupos</label>${gs.map(g => `<label class="check"><input type="checkbox" name="g_${g.id}" ${selG.includes(g.id) ? 'checked' : ''}> ${h(g.nombre)}</label>`).join('')}
      <input type="text" name="grupoNuevo" placeholder="Grupo nuevo (p. ej., 3º ESO B); varios separados por comas" autocomplete="off">
      <label class="campo">Horas en el horario <span class="muted small">(las grises ya están ocupadas)</span></label>
      <div style="overflow-x:auto"><table class="tabla hsel"><thead><tr><th></th>${dias.map(d => `<th>${M.DIAS_TXT[d].slice(0, 3)}</th>`).join('')}</tr></thead>
        <tbody>${franjas.map(f => `<tr><td class="small">${h(f.inicio)}</td>${dias.map(d => celda(d, f)).join('')}</tr>`).join('')}</tbody></table></div>
      <label class="campo">Aula</label><input type="text" name="aula" value="${h(cl?.aula || '')}" autocomplete="off">
      ${botonesModal('Guardar', cl ? '<button class="btn peligro" value="borrar" formnovalidate style="margin-right:auto">Borrar clase</button>' : '')}`);
    if (!r) return;
    if (r._accion === 'borrar') {
      const n = M.all('sesiones', s => s.clase === cl.id).length + M.all('pruebas', p => p.clase === cl.id).length;
      if (!confirm(`¿Borrar la clase «${cl.nombre}»?${n ? `\n\nTiene ${n} sesiones o pruebas, que dejarán de verse.` : ''}\nEl alumnado y el grupo no se borran.`)) return;
      for (const x of hor.filter(x => x.clase === cl.id)) M.borrar('horario', x.id);
      M.borrar('clases', cl.id); location.hash = 'clases'; return;
    }
    // materia
    let mid = r.materia;
    if (mid === 'TUT') { mid = `${c}:TUT`; if (!M.get('materias', mid)) M.put('materias', { id: mid, curso: c, codigo: 'TUT', nombre: 'Tutoría', etapa: 'ESO', horas: 1, color: '#8a6d1f' }, { silencioso: true }); }
    else if (mid === 'nueva') {
      const nom = (r.materiaNueva || '').trim(); if (!nom) return toast('Escribe el nombre de la materia nueva.');
      const cod = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 10) || 'MAT';
      mid = `${c}:${cod}`;
      const PAL = ['#1f6fa8', '#a83261', '#2a8a8a', '#6a4fb3', '#b4532a', '#2f7d5b'];
      if (!M.get('materias', mid)) M.put('materias', { id: mid, curso: c, codigo: cod, nombre: nom, etapa: r.etapa, horas: Number(r.horas) || null, color: PAL[mats.length % PAL.length] }, { silencioso: true });
    }
    // grupos (los nuevos se crean)
    const ids = gs.filter(g => r['g_' + g.id]).map(g => g.id);
    for (const nom of (r.grupoNuevo || '').split(',').map(s => s.trim()).filter(Boolean)) {
      const gid = `${c}:${nom}`; if (!M.get('grupos', gid)) M.put('grupos', { id: gid, curso: c, nombre: nom, tutoria: false }, { silencioso: true });
      if (!ids.includes(gid)) ids.push(gid);
    }
    if (!ids.length) return toast('Elige o escribe al menos un grupo.');
    const m = M.get('materias', mid), gn = ids.map(g => M.get('grupos', g)?.nombre || '');
    const abrev = { GEH: 'GeH', HART: 'Arte', HMC: 'HMC', TUT: 'Tutoría' }[m.codigo] || (m.nombre.split(/[\s(]/)[0] || m.codigo).slice(0, 12);
    const cid = cl?.id || `${c}:${m.codigo}-${gn.map(n => n.replace(/\s+/g, '')).join('+')}`;
    if (!cl && M.get('clases', cid)) return toast('Esa clase ya existe.');
    M.put('clases', { ...(cl || {}), id: cid, curso: c, codigo: cl?.codigo || cid.split(':')[1], materia: mid, grupos: ids, aula: r.aula.trim(),
      nombre: `${m.nombre} · ${gn.join(' + ')}`, corto: `${abrev} ${gn.map(n => n.replace(/º (ESO|Bach) /, 'º ')).join('+')}`, ...(m.codigo === 'TUT' ? { tutoriaLectiva: true } : {}) }, { silencioso: true });
    // horario: se guardan las casillas marcadas y se quitan las desmarcadas
    for (const d of dias) for (const f of franjas) {
      const hid = `${c}:${d}:${f.n}`, e = M.get('horario', hid), on = !!r[`h_${d}_${f.n}`];
      if (on && (!e || e.clase !== cid)) M.put('horario', { id: hid, curso: c, dia: d, franja: f.n, aula: r.aula.trim(), tipo: 'clase', clase: cid }, { silencioso: true });
      else if (!on && e?.clase === cid) M.borrar('horario', hid);
    }
    M.tocar(); toast(cl ? 'Clase guardada.' : 'Clase creada. Añade el alumnado en 👥 Alumnado.', 4000);
    location.hash = 'clase/' + encodeURIComponent(cid); router();
  },

  simular() {
    if (!M.all('curriculo', x => x.curso === cursoId).length && !confirm('No hay programaciones cargadas: las unidades saldrán sin título. ¿Seguir?')) return;
    const r = SIM.simular(cursoId, M.iso(new Date()));
    toast('Simulación hecha: ' + r.map(x => `${x.clase} ${x.sesiones}`).join(' · '), 6000); pintar();
  },
  borrarSim() { if (!confirm('¿Borrar todas las sesiones simuladas?')) return; SIM.borrarSimulacion(); toast('Simulación borrada.'); pintar(); },

  imprimir() { imprimir(); },
  excel() { const t = ($('#vista h1')?.innerText || 'Cuaderno').trim() + ' · ' + M.iso(new Date()); const n = EX.exportarVista($('#vista'), t); toast(n ? `📊 Excel descargado (${n} ${n === 1 ? 'hoja' : 'hojas'}).` : 'Esta pantalla no tiene tablas: usa ⬇ PDF.'); },
  grupoVer({ clase, g }) { grupoSel[clase] = g || ''; pintar(); },
  unidad({ clase, n, e }) { CU.marcarUnidad(clase, Number(n), e); pintar(); },

};
