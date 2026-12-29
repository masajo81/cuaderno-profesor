// Guía de primeros pasos para quien empieza de cero: centro, horario, alumnado y guardado.
// Sale en Hoy hasta completar los cuatro pasos (o hasta ocultarla). Se vuelve a ver desde Ajustes.
import * as M from './model.js';
import * as ST from './storage.js';
import { kvSet } from './db.js';
import { ajustes, cursoId } from './estado.js';
import { alumnosDe, curso, gruposCurso } from './datos.js';
import { pintar } from './nucleo.js';

export function pasosGuia() {
  const c = curso(), hayHorario = M.all('horario', x => x.curso === cursoId).length > 0, gr = gruposCurso();
  return [
    { ok: !!(c?.centro && c?.franjas?.length), t: '🏫 Tu centro y tus horas',
      d: 'Nombre del instituto, localidad, logo (opcional) y horas de clase. Salen en actas e informes.',
      b: '<button class="btn mini" data-act="editarCentro">🏫 Mi centro</button>' },
    { ok: hayHorario, t: '🗓️ Tu horario',
      d: 'Lo más rápido: descarga la plantilla, escribe en Excel una fila por cada hora (día, inicio, fin, materia, grupo y aula) e impórtala. O crea cada clase a mano.',
      b: `<button class="btn mini" data-act="plantillaHorario">⬇ Plantilla Excel</button> <button class="btn mini" data-act="horarioArchivo">📄 Importar horario</button> <button class="btn mini sec" data-act="${c ? 'editarClase' : 'empezarMano'}">✏️ A mano</button>` },
    { ok: gr.length > 0 && gr.every(g => alumnosDe(g.id).length), t: '👥 Tu alumnado',
      d: 'En Grupos, pega la lista de cada grupo: un alumno por línea, copiada de Stilus o de Excel.',
      b: '<button class="btn mini" data-href="grupos">👥 Ir a Grupos</button>' },
    ST.esPC
      ? { ok: ST.estado.permiso === 'granted', t: '💾 Guarda en OneDrive',
          d: 'Elige una carpeta de OneDrive: ahí se guardan tus datos cifrados y una copia cada día. Así los tienes también en el móvil.',
          b: '<button class="btn mini" data-act="conectar">💾 Conectar carpeta</button>' }
      : { ok: !!ajustes.ultimaDescarga || !ST.estado.pendienteEnviar, t: '💾 Guarda tus datos',
          d: 'En el móvil, los datos viven en este navegador. Envíalos cifrados a tu OneDrive o descarga una copia y guárdala fuera.',
          b: '<button class="btn mini" data-act="enviar">⬆ Enviar a OneDrive</button> <button class="btn mini sec" data-act="descargar">⬇ Copia cifrada</button>' }
  ];
}

export function tarjetaGuia({ forzar = false } = {}) {
  const ps = pasosGuia(), hechos = ps.filter(p => p.ok).length, sig = ps.findIndex(p => !p.ok);
  if (!forzar && !ajustes.guiaVer && (ajustes.guiaOculta || sig < 0)) return '';
  const paso = (p, i) => `<div class="paso ${p.ok ? 'hecho' : ''} ${i === sig ? 'actual' : ''}"><div class="fila"><span class="num">${p.ok ? '✓' : i + 1}</span>
    <div style="flex:1"><h3 style="margin:0">${p.t}</h3>${p.ok ? '' : `<p class="small" style="margin:4px 0 6px">${p.d}</p><div class="fila" style="flex-wrap:wrap;gap:6px">${p.b}</div>`}</div></div></div>`;
  return `<div class="card guia-inicio no-imprimir">
    <div class="fila" style="align-items:center"><h2 style="margin:0;flex:1">🧭 Primeros pasos · ${hechos} de ${ps.length}</h2>${forzar ? '' : '<button class="btn mini sec" style="flex:none" data-act="ocultarGuia" title="Se puede volver a ver en Ajustes">Ocultar</button>'}</div>
    <p class="muted small">Con estos cuatro pasos el cuaderno queda listo para pasar lista y poner notas. Lo demás (tutoría, programación, informes) se usa cuando haga falta.</p>
    ${ps.map(paso).join('')}</div>`;
}

export const ACC_GUIA = {
  async ocultarGuia() { ajustes.guiaOculta = true; ajustes.guiaVer = false; await kvSet('ajustes', ajustes); pintar(); },
  async verGuia() { ajustes.guiaOculta = false; ajustes.guiaVer = true; await kvSet('ajustes', ajustes); location.hash = 'hoy'; }
};
