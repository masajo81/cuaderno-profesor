// Núcleo de la interfaz: registro de vistas y acciones, cabecera, pintar y router.
import * as C from './crypto.js';
import * as M from './model.js';
import * as ST from './storage.js';
import * as EV from './evaluacion.js';
import * as CAL from './calendario.js';
import { AYUDA, ATAJOS } from './ayuda.js';
import { aplicarLogo } from './centro.js';
import { curso, gruposCurso, nombreAl } from './datos.js';
import { cursoId, ocultoRev } from './estado.js';
import { $, etiquetarIconos, h, horaMin } from './ui.js';

export const ACCIONES = {};   // data-act → función; las rellena app.js y cada módulo
// ======================================================================
// Estado de guardado (pastilla de la cabecera)
// ======================================================================
export function infoEstado() {
  const e = ST.estado;
  if (e.error) return { cls: 'ko', txt: '✕ Error al guardar', ir: 'ajustes' };
  if (ST.esPC) {
    if (e.permiso === 'sin-carpeta') return { cls: 'warn', txt: '⚠ OneDrive sin conectar', ir: 'ajustes' };
    if (e.permiso !== 'granted') return { cls: 'warn', txt: '⚠ Reconectar OneDrive', ir: 'reconectar' };
    return { cls: 'ok', txt: `✓ OneDrive ${e.ultimoGuardado ? horaMin(e.ultimoGuardado) : ''}`, ir: 'ajustes' };
  }
  if (e.pendienteEnviar) return { cls: 'warn', txt: '↑ Cambios sin enviar', ir: 'ajustes' };
  return { cls: 'ok', txt: '✓ Guardado en el móvil', ir: 'ajustes' };
}
export function pintarEstado() {
  const b = $('#estado'); if (!b) return;
  const i = infoEstado(); b.className = i.cls; b.textContent = i.txt; b.dataset.ir = i.ir;
}
export const vistaActual = () => (location.hash.slice(1) || 'hoy').split('/')[0];
export const cabecera = (titulo, extra = '', atras = '') => `
  <div class="cabecera">
    ${atras ? `<a class="icono" href="${atras}" title="Volver">←</a>` : '<img class="logo-cab" src="img/logo-ms.png" alt="">'}
    <h1>${titulo}</h1>
    <div class="der">${extra}${AYUDA[vistaActual()] ? `<button class="btn mini sec no-imprimir ayuda" data-act="ayuda" title="Guía rápida de esta pantalla">?</button>` : ""}<button class="btn mini sec no-imprimir descarga" data-act="imprimir" title="Descargar en PDF (destino «Guardar como PDF») o imprimir">⬇ PDF</button><button class="btn mini sec no-imprimir descarga" data-act="excel" title="Descargar las tablas de esta pantalla en Excel (.xlsx)">⬇ Excel</button><button id="estado"></button></div>
  </div>`;

// Imprimir o guardar como PDF cualquier pantalla (en el diálogo: destino «Guardar como PDF»).
export function imprimir(horizontal = !!document.querySelector('#vista .aula, #vista .tabla.acta, #vista .tabla.notas')) {
  let st = document.getElementById('estilo-pagina');
  if (!st) { st = document.createElement('style'); st.id = 'estilo-pagina'; document.head.appendChild(st); }
  st.textContent = `@page { size: A4 ${horizontal ? 'landscape' : 'portrait'}; margin: 12mm; }`;
  document.querySelectorAll('#vista details').forEach(d => { d.dataset.abierto = d.open; d.open = true; });
  const antes = document.title; document.title = ($('#vista h1')?.innerText || 'Cuaderno').replace(/[\\/:*?"<>|]/g, '-') + ' · ' + M.iso(new Date());
  window.print();
  document.title = antes;
  document.querySelectorAll('#vista details').forEach(d => { d.open = d.dataset.abierto === 'true'; });
}
// ======================================================================
// Router
// ======================================================================
export const VISTAS = {};   // las rellena app.js y cada módulo
export const SECCION = { grupos: 'clases', clase: 'clases', lista: 'hoy', grupo: 'clases', alumno: 'clases', calificar: 'clases', importar: 'clases' };
export function pintar() {
  if (!C.unlocked()) return;
  EV.fijarEscala(curso()?.escala);
  CAL.fijarCalendario(curso() || { id: cursoId });
  const [v, ...args] = (location.hash.slice(1) || 'hoy').split('/');
  const fn = VISTAS[v] || VISTAS.hoy;
  const sec = SECCION[v] || v;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === sec));
  $('#nav a[data-v="tutoria"]')?.classList.toggle('hidden', !gruposCurso().some(g => g.tutoria) || ocultoRev());
  $('#vista').innerHTML = ocultoRev() && /^tut/.test(v) ? cabecera('Tutoría') + '<div class="card vacio">👁 Oculto en el modo revisión: datos confidenciales de tutoría.</div>' : fn(...args.map(decodeURIComponent));
  pintarEstado();
  aplicarLogo();
  etiquetarIconos($('#vista'));
}
export function router() { pintar(); window.scrollTo(0, 0); }
// ---------- Buscador rápido de alumnos (menú lateral; en el móvil, arriba de Hoy). Tecla «/» para buscar ----------
export const cajaBuscar = (extra = '') => `<div class="buscar no-imprimir ${extra}"><input type="search" class="buscar-in" placeholder="🔎 Buscar alumno…" autocomplete="off" aria-label="Buscar alumno"><div class="buscar-res hidden"></div></div>`;
export function resultadosBuscar(q) {
  const t = EV.sinTildes(q); if (t.length < 2) return [];
  const gs = new Map(gruposCurso().map(g => [g.id, g])), pals = t.split(' ');
  return M.all('alumnos', a => gs.has(a.grupo)).filter(a => { const n = EV.sinTildes(`${a.nombre} ${a.apellidos}`); return pals.every(p => n.includes(p)); })
    .sort((a, b) => nombreAl(a).localeCompare(nombreAl(b), 'es')).slice(0, 8).map(a => ({ a, g: gs.get(a.grupo) }));
}
export function pintarBuscar(inp) {
  const box = inp.nextElementSibling, rs = resultadosBuscar(inp.value);
  box.classList.toggle('hidden', EV.sinTildes(inp.value).length < 2);
  box.innerHTML = rs.length ? rs.map(x => `<div class="buscar-fila"><button type="button" class="buscar-it" data-ir="alumno/${encodeURIComponent(x.a.id)}">${h(nombreAl(x.a))}<small>${h(x.g.nombre)}${x.a.neae ? ' · NEAE' : ''}</small></button>${x.g.tutoria ? `<button type="button" class="buscar-tut" data-ir="tutalumno/${encodeURIComponent(x.a.id)}" title="Ficha de tutoría">🎓</button>` : ''}</div>`).join('')
    : '<div class="buscar-vacio">Sin resultados</div>';
}
