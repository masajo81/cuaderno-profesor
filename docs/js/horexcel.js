// Horario desde una hoja de Excel (o CSV) sencilla: una fila por cada hora de la semana.
// Columnas: Día · Inicio · Fin · Materia · Grupo · Aula. Sin grupo = otra tarea (guardia, reunión…).
// Se convierte al mismo formato que el archivo JSON de horario y se importa igual. Todo en el dispositivo.
import { abrirExcel } from './evaluacion.js';
import { libro } from './excel.js';

export const COLUMNAS = ['Día', 'Inicio', 'Fin', 'Materia', 'Grupo', 'Aula'];
const EJEMPLO = [
  ['Lunes', '08:30', '09:25', 'Lengua Castellana y Literatura', '1º ESO A', '105'],
  ['Lunes', '09:25', '10:20', 'Guardia', '', ''],
  ['Martes', '08:30', '09:25', 'Lengua Castellana y Literatura', '1º ESO A', '105'],
  ['Martes', '11:45', '12:40', 'Tutoría', '1º ESO A', '105'],
  ['Miércoles', '10:20', '11:15', 'Literatura Universal', '1º Bach B + 1º Bach C', '201']
];

const sinTilde = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const DIAS = { lunes: 'lunes', martes: 'martes', miercoles: 'miercoles', jueves: 'jueves', viernes: 'viernes', l: 'lunes', m: 'martes', x: 'miercoles', j: 'jueves', v: 'viernes', lu: 'lunes', ma: 'martes', mi: 'miercoles', ju: 'jueves', vi: 'viernes' };
const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'a', 'en', 'para', 'con']);

// Hora: «8:30», «08.30», «8:30:00» o el número que guarda Excel (fracción del día)
export function hora(v) {
  if (typeof v === 'number' && v >= 0 && v < 1) { const m = Math.round(v * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  const m = String(v ?? '').trim().match(/^(\d{1,2})[:.h](\d{2})/);
  return m && +m[1] < 24 && +m[2] < 60 ? m[1].padStart(2, '0') + ':' + m[2] : null;
}
const aMin = t => +t.slice(0, 2) * 60 + +t.slice(3);

// Código corto de una materia: iniciales de las palabras con sentido (Lengua Castellana y Literatura → LCL)
function codigoDe(nombre, usados) {
  const pal = sinTilde(nombre).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(p => p && !PALABRAS_VACIAS.has(p));
  let base = (pal.length > 1 ? pal.map(p => /^\d/.test(p) ? p : p[0]).join('') : (pal[0] || 'MAT').slice(0, 4)).toUpperCase().slice(0, 6) || 'MAT';
  let c = base, i = 2; while (usados.has(c)) c = base + i++;
  usados.add(c); return c;
}
const etapaDe = g => /bach/i.test(g) ? 'Bachillerato' : /eso/i.test(g) ? 'ESO' : /fp|ciclo|grado/i.test(g) ? 'FP' : '';
const nivelDe = g => (g.match(/^\s*(\d+\s*º\s*(ESO|Bach\w*|FP\w*)?)/i)?.[1] || '').trim();
const partirGrupos = g => String(g || '').split(/\s*[+,;]\s*/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
const esTutoria = n => /^tutor[ií]a( (lectiva|de grupo|con (el )?(grupo|alumnado)))?$/i.test(String(n).trim());

// filas: lista de listas (la primera con títulos). Devuelve el objeto de horario y un resumen.
export function horarioDeFilas(filas, { curso, centro = '', franjasPrevias = [] } = {}) {
  const ini = filas.findIndex(f => f.some(c => /^d[ií]a$/i.test(String(c ?? '').trim())) && f.some(c => /materia|actividad/i.test(String(c ?? ''))));
  if (ini < 0) throw new Error('No encuentro la fila de títulos (Día, Inicio, Fin, Materia, Grupo, Aula). Usa la plantilla.');
  const tit = filas[ini].map(c => sinTilde(c));
  const col = re => tit.findIndex(t => re.test(t));
  const C = { dia: col(/^dia$/), ini: col(/^(inicio|hora inicio|desde|entrada|hora)$/), fin: col(/^(fin|hora fin|hasta|salida)$/), mat: col(/materia|actividad/), gru: col(/^(grupo|grupos|curso)$/), aula: col(/^(aula|lugar|espacio)$/) };
  if (C.dia < 0 || C.ini < 0 || C.mat < 0) throw new Error('Faltan columnas: hacen falta al menos Día, Inicio y Materia.');

  const filasOk = [], errores = [];
  filas.slice(ini + 1).forEach((f, i) => {
    const n = ini + i + 2, txt = k => C[k] >= 0 ? String(f[C[k]] ?? '').trim() : '';
    if (!f.some(c => String(c ?? '').trim())) return;           // fila vacía
    const dia = DIAS[sinTilde(txt('dia')).replace(/\.$/, '')];
    let i0 = hora(f[C.ini]), f0 = C.fin >= 0 ? hora(f[C.fin]) : null;
    const rango = String(f[C.ini] ?? '').match(/(\d{1,2}[:.]\d{2})\s*[-–a]\s*(\d{1,2}[:.]\d{2})/);   // «08:30-09:25» en una sola columna
    if (rango) { i0 = hora(rango[1]); f0 = hora(rango[2]); }
    const mat = txt('mat');
    if (!dia) return errores.push(`Fila ${n}: el día «${txt('dia')}» no es de lunes a viernes.`);
    if (!i0) return errores.push(`Fila ${n}: la hora de inicio «${txt('ini')}» no es válida (escribe 08:30).`);
    if (!f0) { const prev = franjasPrevias.find(x => x.inicio === i0); f0 = prev?.fin || null; }
    if (!f0) return errores.push(`Fila ${n}: falta la hora de fin.`);
    if (f0 <= i0) return errores.push(`Fila ${n}: la hora de fin es anterior a la de inicio.`);
    if (!mat) return errores.push(`Fila ${n}: falta la materia o la actividad.`);
    filasOk.push({ n, dia, ini: i0, fin: f0, mat, grupos: partirGrupos(txt('gru')), aula: txt('aula') });
  });
  if (errores.length) throw new Error(errores.slice(0, 6).join('\n') + (errores.length > 6 ? `\n… y ${errores.length - 6} errores más.` : ''));
  if (!filasOk.length) throw new Error('La hoja no tiene ninguna hora debajo de los títulos.');

  // Franjas: las de Mi centro si todas las horas coinciden; si no, las del archivo (con los recreos entre medias)
  const prevSes = franjasPrevias.filter(x => x.n !== 'recreo');
  let franjas;
  if (prevSes.length && filasOk.every(r => prevSes.some(x => x.inicio === r.ini))) franjas = franjasPrevias;
  else {
    const pares = [...new Map(filasOk.map(r => [r.ini, r.fin])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (let i = 1; i < pares.length; i++) if (pares[i][0] < pares[i - 1][1]) throw new Error(`Las horas ${pares[i - 1][0]}-${pares[i - 1][1]} y ${pares[i][0]}-${pares[i][1]} se solapan. Revisa las horas de inicio y fin.`);
    franjas = []; let k = 0;
    pares.forEach(([a, b], i) => {
      if (i && aMin(a) - aMin(pares[i - 1][1]) >= 15) franjas.push({ n: 'recreo', inicio: pares[i - 1][1], fin: a });
      franjas.push({ n: ++k, inicio: a, fin: b });
    });
  }
  const franjaDe = t => franjas.find(x => x.n !== 'recreo' && x.inicio === t)?.n;

  const usados = new Set(), materias = {}, codMat = {}, clases = {}, otras = {}, horario = {}, ocupado = {};
  let tutoria = null;
  for (const r of filasOk) {
    const fr = franjaDe(r.ini), clave = `${r.dia}:${fr}`;
    if (ocupado[clave]) throw new Error(`Filas ${ocupado[clave]} y ${r.n}: dos cosas el mismo día a la misma hora.`);
    ocupado[clave] = r.n;
    const e = { franja: fr, ...(r.aula ? { aula: r.aula } : {}) };
    if (esTutoria(r.mat) && r.grupos.length === 1) {
      tutoria = r.grupos[0]; otras.TUT = { nombre: 'Tutoría' }; e.otra = 'TUT';
    } else if (!r.grupos.length) {
      const k = 'OT-' + (sinTilde(r.mat).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'otra');
      otras[k] = { nombre: r.mat }; e.otra = k;
    } else {
      const km = sinTilde(r.mat) + '|' + nivelDe(r.grupos[0]);
      const cod = codMat[km] ||= codigoDe(r.mat, usados);
      materias[cod] ||= { nombre: r.mat, etapa: etapaDe(r.grupos[0]), curso: nivelDe(r.grupos[0]), horas_semana: 0 };
      const kc = `${cod}-${r.grupos.map(g => g.replace(/\s+|º/g, '')).join('+')}`;
      if (!clases[kc]) clases[kc] = { materia: cod, grupos: r.grupos, aula: r.aula, _n: 0 };
      else if (!clases[kc].aula && r.aula) clases[kc].aula = r.aula;
      materias[cod].horas_semana = Math.max(materias[cod].horas_semana, ++clases[kc]._n);   // horas de un grupo
      e.clase = kc;
    }
    (horario[r.dia] ||= []).push(e);
  }
  for (const c of Object.values(clases)) delete c._n;
  const cfg = { curso_escolar: curso, centro, franjas, materias, clases, otras, horario, pesos_de_serie: false, ...(tutoria ? { tutoria } : {}) };
  return { cfg, resumen: { horas: filasOk.length, clases: Object.keys(clases).length, otras: Object.keys(otras).filter(k => k !== 'TUT').length, tutoria, nombres: Object.entries(clases).map(([, c]) => `${materias[c.materia].nombre} · ${c.grupos.join(' + ')}`) } };
}

// CSV (Excel en español lo guarda con «;»)
export function filasCSV(txt) {
  const lin = String(txt).replace(/^\uFEFF/, '').split(/\r?\n/);
  const sep = (lin[0].match(/;/g) || []).length >= (lin[0].match(/,/g) || []).length ? ';' : ',';
  return lin.map(l => { const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) { const ch = l[i];
      if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out; });
}

// Archivo elegido (.xlsx o .csv) → filas de la primera hoja con datos
export async function filasDeArchivo(file) {
  if (/\.csv$|\.txt$/i.test(file.name)) return filasCSV(await file.text());
  if (/\.xls$/i.test(file.name)) throw new Error('Es un .xls antiguo: ábrelo en Excel y guárdalo como .xlsx.');
  const hojas = await abrirExcel(file);
  for (const hj of hojas) {
    const f = await hj.leer(), nums = Object.keys(f).map(Number).sort((a, b) => a - b);
    if (!nums.length) continue;
    const ncol = Math.max(...nums.map(r => Math.max(...Object.keys(f[r]).map(Number))));
    const filas = []; for (let r = 1; r <= nums[nums.length - 1]; r++) filas.push(Array.from({ length: ncol }, (_, c) => f[r]?.[c + 1] ?? ''));
    if (filas.some(x => x.some(c => /^d[ií]a$/i.test(String(c).trim())))) return filas;
  }
  throw new Error('Ninguna hoja tiene la fila de títulos Día, Inicio, Fin, Materia, Grupo, Aula.');
}

// Plantilla vacía con un ejemplo, para rellenar en Excel
export function plantilla() {
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `<h2>Horario</h2><table><thead><tr>${COLUMNAS.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${EJEMPLO.map(f => `<tr>${f.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return libro([card.querySelector('table')], 'Horario');
}
