// Mi centro: nombre, localidad, logo y horas de clase del curso. Sirve para que otro profesor
// use el cuaderno con su instituto (cabeceras de actas e informes) y para empezar sin archivo de horario.
import * as M from './model.js';
import { kvGet, kvSet } from './db.js';
import { cursoId } from './estado.js';
import { $, h, modal, botonesModal, toast, elegirArchivo } from './ui.js';

const LOGO_IES = 'img/logo-ies.png';
// Plantilla de horas para quien empieza a mano (sesiones de 55 min y recreo de media hora)
const HORAS_TIPO = ['08:30-09:25', '09:25-10:20', '10:20-11:15', 'Recreo 11:15-11:45', '11:45-12:40', '12:40-13:35', '13:35-14:30'];

// Datos del centro del curso activo (o del curso que se pase)
export function centro(c = M.get('cursos', cursoId)) {
  c = c || {};
  let nombre = String(c.centro || '').trim(), localidad = String(c.localidad || '').trim();
  const m = nombre.match(/^(.*?)\s*\(([^)]+)\)\s*$/);   // «IES Zorrilla (Valladolid)»
  if (m) { nombre = m[1]; localidad = localidad || m[2]; }
  const logo = c.logo || (/zorrilla/i.test(nombre) && c.logo !== '' ? LOGO_IES : '');
  return { nombre, localidad, logo, ms: c.logoMS !== false };
}
export const lineaCentro = (k = centro()) => [k.nombre, k.localidad].filter(Boolean).join(' · ');

// Cabecera de documentos imprimibles (actas, expedientes, informes)
export function cabeceraDoc(sub = '', { ms = true } = {}) {
  const k = centro(), c = M.get('cursos', cursoId) || {}, lin = lineaCentro(k);
  return `<div class="acta-cab">${k.logo ? `<img src="${h(k.logo)}" alt="${h(k.nombre)}">` : ''}<div>${lin ? `<b>${h(lin.toUpperCase())}</b><br>` : ''}<span class="small">Curso ${h(c.nombre || c.id || '')}${sub ? ' · ' + sub : ''}</span></div>${ms && k.ms ? '<img src="img/logo-ms.png" alt="" style="margin-left:auto">' : ''}</div>`;
}

// Logo del centro en la pantalla de entrada y en el menú. Se recuerda (sin cifrar: no es un dato personal)
// para mostrarlo antes de abrir el cuaderno.
function ponerLogo(v) {
  document.querySelectorAll('img.logo-ies, #nav .centro img').forEach(img => {
    if (v?.logo) { img.src = v.logo; img.alt = v.nombre || 'Logo del centro'; img.hidden = false; }
    else { img.removeAttribute('src'); img.hidden = true; }
  });
}
let ultimo = '';
export function aplicarLogo() {
  const k = centro(), v = { nombre: lineaCentro(k), logo: k.logo };
  const j = JSON.stringify(v); if (j === ultimo) return; ultimo = j;
  ponerLogo(v); kvSet('centroVista', v).catch(() => {});
}
export async function logoInicial() { ponerLogo(await kvGet('centroVista')); }

// ---------- horas de clase (franjas) ----------
const hhmm = s => { const m = String(s).match(/^(\d{1,2})[:.](\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? m[1].padStart(2, '0') + ':' + m[2] : null; };
export const textoFranjas = fr => (fr?.length ? fr.map(f => `${f.n === 'recreo' ? 'Recreo ' : ''}${f.inicio}-${f.fin}`) : HORAS_TIPO).join('\n');
export function leerFranjas(txt) {
  const out = []; let n = 0;
  for (const lin of String(txt || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    const m = lin.match(/(\d{1,2}[:.]\d{2})\s*[-–a]\s*(\d{1,2}[:.]\d{2})/); if (!m) throw new Error(`No entiendo la línea «${lin}». Escribe, por ejemplo, 08:30-09:25.`);
    const ini = hhmm(m[1]), fin = hhmm(m[2]); if (!ini || !fin || fin <= ini) throw new Error(`Horas no válidas en «${lin}».`);
    if (out.length && ini < out[out.length - 1].fin) throw new Error(`«${lin}» empieza antes de que acabe la anterior.`);
    out.push({ n: /recreo|descanso/i.test(lin) ? 'recreo' : ++n, inicio: ini, fin });
  }
  if (!n) throw new Error('Escribe al menos una sesión de clase.');
  return out;
}

// Imagen elegida → PNG pequeño (alto máx. 240 px) en dataURL, para guardarlo cifrado con el cuaderno
async function leerLogo(file) {
  const bm = await createImageBitmap(file), alto = Math.min(240, bm.height), ancho = Math.round(bm.width * alto / bm.height);
  const cv = document.createElement('canvas'); cv.width = ancho; cv.height = alto;
  cv.getContext('2d').drawImage(bm, 0, 0, ancho, alto); bm.close?.();
  return cv.toDataURL('image/png');
}

// ---------- tarjeta de Ajustes ----------
export function tarjetaCentro() {
  const c = M.get('cursos', cursoId), k = centro(c), fr = c?.franjas || [];
  const ses = fr.filter(f => f.n !== 'recreo');
  return `<div class="card"><h2>🏫 Mi centro</h2>
    <div class="fila" style="align-items:center;gap:12px">${k.logo ? `<img src="${h(k.logo)}" alt="" style="max-height:48px;max-width:160px">` : ''}
      <p class="small" style="margin:0"><b>${h(k.nombre || 'Sin nombre')}</b>${k.localidad ? ' · ' + h(k.localidad) : ''}<br>
      ${ses.length ? `${ses.length} sesiones, de ${h(fr[0].inicio)} a ${h(fr[fr.length - 1].fin)}` : '⚠️ Sin horas de clase'}</p></div>
    <p class="muted small">Sale en la cabecera de actas, expedientes e informes.</p>
    <button class="btn mini sec no" data-act="editarCentro">✏️ Cambiar centro, logo y horas</button></div>`;
}

// ---------- formulario (Ajustes y asistente de inicio) ----------
export async function editarCentro({ inicio = false } = {}) {
  const nuevoCurso = !M.get('cursos', cursoId);   // cuaderno empezado de cero: sin los pesos de serie
  const c = M.get('cursos', cursoId) || { id: cursoId, nombre: cursoId }, k = centro(c);
  let logo = k.logo;
  const tienenHorario = M.all('horario', x => x.curso === cursoId).length > 0;
  const r = await modal(`<h2>${inicio ? 'Paso 1 de 2 · Tu centro y tus horas' : '🏫 Mi centro'}</h2>
    ${inicio ? '<p class="small">Después crearás tus clases: materia, grupo y horas de la semana.</p>' : ''}
    <label class="campo">Nombre del centro</label><input name="nombre" required value="${h(k.nombre)}" placeholder="IES …">
    <label class="campo">Localidad</label><input name="localidad" value="${h(k.localidad)}" placeholder="Para «En … , a … de …» de las actas">
    <label class="campo">Logo (opcional)</label>
    <div class="fila" style="align-items:center;gap:10px"><img id="cen-logo" alt="" style="max-height:48px;max-width:160px;${logo ? '' : 'display:none'}">
      <button type="button" class="btn mini sec" id="cen-elegir">🖼 Elegir imagen</button><button type="button" class="btn mini sec" id="cen-quitar" ${logo ? '' : 'hidden'}>Quitar</button></div>
    <label class="check"><input type="checkbox" name="ms" ${k.ms && !inicio && !nuevoCurso ? 'checked' : ''}> Poner también el logo «MS Historia» en los documentos</label>
    <label class="campo">Horas de clase (una por línea; el recreo, con la palabra «Recreo»)</label>
    <textarea name="franjas" rows="9" style="font-family:monospace">${h(textoFranjas(c.franjas))}</textarea>
    ${tienenHorario ? '<p class="muted small">⚠️ Ya hay clases en el horario: cambia las horas, pero no añadas ni quites sesiones en medio, o las clases quedarían en otra hora.</p>' : ''}
    <div class="err" id="cen-err"></div>
    ${botonesModal(inicio ? 'Siguiente: crear clases' : 'Guardar')}`, {
    onOpen: f => {
      const img = f.querySelector('#cen-logo'), q = f.querySelector('#cen-quitar'); if (logo) img.src = logo;
      f.querySelector('#cen-elegir').onclick = async () => {
        const file = await elegirArchivo('image/*'); if (!file) return;
        try { logo = await leerLogo(file); img.src = logo; img.style.display = ''; q.hidden = false; } catch { toast('No se pudo leer la imagen.'); }
      };
      q.onclick = () => { logo = ''; img.removeAttribute('src'); img.style.display = 'none'; q.hidden = true; };
      f.querySelector('button[value=ok]').addEventListener('click', ev => {   // validar sin cerrar
        try { leerFranjas(f.franjas.value); } catch (e) { ev.preventDefault(); f.querySelector('#cen-err').textContent = e.message; }
      });
    }
  });
  if (!r) return false;
  const nuevo = { ...c, centro: r.nombre.trim(), localidad: r.localidad.trim(), logo: logo === LOGO_IES ? undefined : logo, logoMS: !!r.ms, franjas: leerFranjas(r.franjas), ...(nuevoCurso || inicio ? { pesosDeSerie: false } : {}) };
  if (logo === '' ) nuevo.logo = '';   // quitado a propósito (también el del IES Zorrilla)
  M.put('cursos', nuevo); aplicarLogo(); toast('Centro guardado.');
  return true;
}
