// Fase 4: evaluación. Pruebas (instrumentos), calificaciones, ponderación, rúbrica del cuaderno,
// cálculo por instrumentos y por criterios, e importación de los Excel del profesor (todo en local).
import * as M from './model.js';

export const TIPOS = {
  examen: 'Exámenes', cuaderno: 'Cuaderno', practica: 'Prácticas (mapas, comentarios…)',
  proyecto: 'Proyectos / trabajos', oral: 'Pruebas orales', registro: 'Observación / registro'
};
// Ponderación por defecto, sacada de tus Excel y programaciones 2026-27.
const POR_DEFECTO = {
  GEH: { examen: 70, cuaderno: 20, practica: 10 },
  HMC: { examen: 90, cuaderno: 10 },
  HART: { examen: 51, practica: 39, proyecto: 7.5, registro: 2.5 }
};

// ---------- Rúbrica del cuaderno (4 criterios × 1-4 puntos; nota = puntos × 10 / 16) ----------
export const RUBRICA = [
  { k: 'Presentación', d: ['Sin márgenes ni numeración; sucio u hojas sueltas', 'Fallos frecuentes en márgenes, numeración o limpieza', 'Algún fallo aislado', 'Márgenes, hojas numeradas, sin tachones'] },
  { k: 'Organización', d: ['Sin títulos ni fechas; no marca conceptos', 'Títulos poco visibles, faltan fechas o subraya todo', 'Falta algún título o fecha', 'Títulos destacados, fecha y conceptos clave'] },
  { k: 'Escritura', d: ['Ilegible o más de 6 faltas', 'Difícil de leer en partes. 4-6 faltas', 'Legible con irregularidades. 2-3 faltas', 'Letra clara. 0-1 faltas'] },
  { k: 'Contenido', d: ['Falta la mayor parte', 'Faltan varias actividades; esquemas incompletos', 'Faltan 1-2 actividades o algún esquema', 'Todo completo, con título y leyenda'] }
];
export const notaRubrica = rub => (rub && rub.every(x => x >= 1 && x <= 4)) ? Math.round(rub.reduce((a, b) => a + b, 0) * 10 / 16 * 100) / 100 : null;

// ---------- Datos ----------
export const pruebasDe = (clase, ev) => M.all('pruebas', p => p.clase === clase && (ev == null || Number(p.ev) === Number(ev)))
  .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.orden ?? 999) - (b.orden ?? 999) || (a.suma || a.nombre).localeCompare(b.suma || b.nombre, 'es') || a.nombre.localeCompare(b.nombre, 'es'));
export const califId = (prueba, alumno) => `${prueba}|${alumno}`;
export const calif = (prueba, alumno) => M.get('calif', califId(prueba, alumno));
export function ponerNota(prueba, alumno, datos) {
  const id = califId(prueba, alumno);
  if (datos == null) return M.borrar('calif', id);
  M.put('calif', { ...(M.get('calif', id) || {}), id, prueba, alumno, ...datos });
}
// Nota sobre la que se califica la prueba (por defecto 10). Ej.: PP y PE de Arte, sobre 5 cada una.
export const maxDe = p => Number(p?.max) > 0 ? Number(p.max) : 10;
// Valor bruto (tal como se escribe: 0..max)
export const bruto = c => c == null ? null : c.np ? 0 : c.rub ? notaRubrica(c.rub) : (typeof c.nota === 'number' ? c.nota : null);
// Valor normalizado sobre 10
export const valor = c => { const b = bruto(c); if (b == null) return null; const p = M.get('pruebas', c.prueba); return c.rub ? b : b * 10 / maxDe(p); };
// Agrupa las pruebas que se suman (mismo «suma») en una sola nota sobre 10.
// Devuelve [{ id, tipo, criterios, partes:[pruebas] }]
export function unidadesDeNota(pruebas) {
  const grupos = new Map();
  for (const p of pruebas) { const k = p.suma ? 'suma:' + p.suma : p.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); }
  return [...grupos.values()].map(ps => ({ id: ps[0].id, tipo: ps.find(p => p.tipo === 'examen')?.tipo || ps[0].tipo, criterios: [...new Set(ps.flatMap(p => p.criterios || []))], partes: ps }));
}
// Nota sobre 10 de una unidad (prueba sola o suma de partes). Si falta alguna parte, provisional con las que hay.
export function valorUnidad(u, alumno) {
  let s = 0, m = 0, alguna = false;
  for (const p of u.partes) { const b = bruto(calif(p.id, alumno)); if (b == null) continue; alguna = true; s += p.tipo === 'cuaderno' && calif(p.id, alumno)?.rub ? b * maxDe(p) / 10 : b; m += maxDe(p); }
  return alguna ? s * 10 / m : null;
}

export function ponderacion(clase, ev) {
  const p = M.get('ponderacion', `${clase}|${ev}`);
  if (p) return p.pesos;
  const cl = M.get('clases', clase), cod = M.get('materias', cl?.materia)?.codigo;
  return { ...(POR_DEFECTO[cod] || { examen: 70, cuaderno: 20, practica: 10 }) };
}
export const guardarPonderacion = (clase, ev, pesos) => M.put('ponderacion', { id: `${clase}|${ev}`, clase, ev, pesos });

export const CALIF = n => n == null ? '' : n >= 8.6 ? 'SB' : n >= 6.6 ? 'NT' : n >= 5.6 ? 'BI' : n >= 4.6 ? 'SU' : 'IN';
const media = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
export const r2 = n => n == null ? null : Math.round(n * 100) / 100;

// Nota de una evaluación por instrumentos (como en tus Excel). Si falta algún tipo, se reparte su peso.
export function notaEval(clase, ev, alumno, pruebas = pruebasDe(clase, ev)) {
  const pesos = ponderacion(clase, ev), porTipo = {};
  for (const u of unidadesDeNota(pruebas)) { const v = valorUnidad(u, alumno); if (v != null) (porTipo[u.tipo] ||= []).push(v); }
  let suma = 0, w = 0; const medias = {};
  for (const [t, vs] of Object.entries(porTipo)) { medias[t] = media(vs); const pw = Number(pesos[t]) || 0; if (pw) { suma += medias[t] * pw; w += pw; } }
  return { nota: w ? r2(suma / w) : null, medias };
}
// Nota por criterios (programación): media de las pruebas de cada criterio, ponderada con su peso.
export function notaCriterios(clase, alumno, criterios, ev = null) {
  const us = unidadesDeNota(pruebasDe(clase, ev)).filter(u => u.criterios.length);
  const porCrit = {};
  for (const u of us) { const v = valorUnidad(u, alumno); if (v == null) continue; for (const c of u.criterios) (porCrit[c] ||= []).push(v); }
  let s = 0, w = 0; const det = {};
  for (const c of criterios || []) { const m = media(porCrit[c.id] || []); if (m == null) continue; det[c.id] = r2(m); s += m * (c.peso || 0); w += (c.peso || 0); }
  return { nota: w ? r2(s / w) : null, det };
}
export function notaFinal(clase, alumno) {
  const ns = [1, 2, 3].map(ev => notaEval(clase, ev, alumno).nota).filter(n => n != null);
  return ns.length ? r2(media(ns)) : null;
}

// ======================================================================
// Lector mínimo de .xlsx (ZIP + XML) en el navegador. Nada sale del dispositivo.
// ======================================================================
async function inflar(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const s = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function leerZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('No es un archivo Excel (.xlsx).');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  const td = new TextDecoder(), files = {};
  for (let i = 0; i < n; i++) {
    const met = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = async () => {
      const lnl = v.getUint16(off + 26, true), lxl = v.getUint16(off + 28, true), ini = off + 30 + lnl + lxl;
      const raw = u8.subarray(ini, ini + csize);
      return td.decode(met === 0 ? raw : await inflar(raw));
    };
    p += 46 + nl + xl + cl;
  }
  return files;
}
const xml = t => new DOMParser().parseFromString(t, 'application/xml');
const colNum = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
export const colLetra = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

export async function abrirExcel(file) {
  const z = await leerZip(await file.arrayBuffer());
  const ss = z['xl/sharedStrings.xml'] ? [...xml(await z['xl/sharedStrings.xml']()).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = xml(await z['xl/workbook.xml']()), rels = xml(await z['xl/_rels/workbook.xml.rels']());
  const relMap = {}; for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?xl\//, '');
  const hojas = [];
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const ruta = 'xl/' + relMap[rid];
    hojas.push({ nombre: s.getAttribute('name').trim(), leer: async () => {
      const d = xml(await z[ruta]()); const filas = {};
      for (const c of d.getElementsByTagName('c')) {
        const ref = c.getAttribute('r'), t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0];
        let val = vEl ? vEl.textContent : (c.getElementsByTagName('t')[0]?.textContent ?? null);
        if (val == null) continue;
        if (t === 's') val = ss[Number(val)];
        else if (t !== 'str' && t !== 'inlineStr' && t !== 'b' && t !== 'e' && val !== '' && !isNaN(Number(val))) val = Number(val);
        const r = Number(ref.match(/\d+/)[0]);
        (filas[r] ||= {})[colNum(ref)] = val;
      }
      return filas;
    } });
  }
  return hojas;
}

const TIPO_DE_CABECERA = [[/^PE$|EX[ÁA]M|^EX\.|^T\d/i, 'examen'], [/CUAD|ALIANZA|STANDARD/i, 'cuaderno'], [/^PP$|^COM|MAPA|PR[ÁA]CT|COMENT|L[ÁA]MINA/i, 'practica'], [/PROYECT|TRABAJ|^ESQ|^E[a-z]+_T\d/i, 'proyecto'], [/ORAL|EXPOS/i, 'oral'], [/REGISTRO|ACTITUD|OBSERV/i, 'registro']];
const EV_DE_TEXTO = t => /PRIMERA|1\s*[ªº.]?\s*EV|1\s*TRIM/i.test(t) ? 1 : /SEGUNDA|2\s*[ªº.]?\s*EV|2\s*TRIM/i.test(t) ? 2 : /TERCERA|3\s*[ªº.]?\s*EV|3\s*TRIM/i.test(t) ? 3 : null;
export const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Analiza una hoja de calificaciones: fila de cabecera (la que contiene "ALUMNOS"), columnas y alumnado.
export function analizarHoja(filas, nombreHoja = '') {
  const nums = Object.keys(filas).map(Number).sort((a, b) => a - b);
  const fCab = nums.find(r => Object.values(filas[r]).some(v => /ALUMN/i.test(String(v))));
  if (!fCab) return null;
  const colNom = Number(Object.entries(filas[fCab]).find(([, v]) => /ALUMN/i.test(String(v)))[0]);
  const alumnos = [];
  for (const r of nums.filter(r => r > fCab)) {
    const n = filas[r][colNom];
    if (typeof n !== 'string' || !n.trim() || /^(media|total|nota)/i.test(n)) { if (alumnos.length) break; else continue; }
    alumnos.push({ fila: r, nombre: n.trim() });
  }
  // grupo de cabecera (fila de arriba: EXÁMENES, CUADERNO…) que se arrastra hacia la derecha
  const sup = filas[fCab - 1] || {}, maxCol = Math.max(...nums.flatMap(r => Object.keys(filas[r]).map(Number)));
  let grupo = '', cabArrastre = ''; const columnas = [];
  const evHoja = EV_DE_TEXTO(nombreHoja) || (/1/.test(nombreHoja) ? 1 : /2/.test(nombreHoja) ? 2 : /3/.test(nombreHoja) ? 3 : null);
  // evaluación por columna: rótulos «PRIMERA EVALUACIÓN»… en filas superiores (se arrastran a la derecha)
  const evCol = {};
  for (const r of nums.filter(r => r < fCab)) {
    let actual = null;
    for (let c = 1; c <= maxCol; c++) { const e = filas[r][c] != null ? EV_DE_TEXTO(String(filas[r][c])) : null; if (e) actual = e; if (actual && !evCol[c]) evCol[c] = actual; }
  }
  for (let c = colNom + 1; c <= maxCol; c++) {
    if (sup[c] && !EV_DE_TEXTO(String(sup[c]))) grupo = String(sup[c]);
    const ev = evHoja || evCol[c] || 1;
    const cab = filas[fCab][c] != null ? String(filas[fCab][c]).trim() : '';
    const valores = alumnos.map(a => filas[a.fila][c]).filter(v => typeof v === 'number' || (typeof v === 'string' && /^\d+([.,]\d+)?$/.test(v.trim())));
    if (!cab && !valores.length) continue;
    const calculada = /MEDIA|NOTA|TOTAL|CALIF/i.test(cab);
    let tipo = '';
    if (!calculada && valores.length) for (const [re, t] of TIPO_DE_CABECERA) if (re.test(grupo) || re.test(cab)) { tipo = t; break; }
    if (!calculada && valores.length && !tipo) tipo = 'examen';
    // «EVALUACIÓN INICIAL» suele ocupar varias columnas con la cabecera solo en la primera.
    if (cab) cabArrastre = cab;
    if (/INICIAL/i.test(grupo + cab + (cab ? '' : cabArrastre))) tipo = '';
    // Columnas de «hecho / no hecho» (solo 0 y 1): se pasan a 10 / 0.
    const nv = valores.map(v => aNumero(v));
    const escala = nv.length > 0 && nv.every(v => v === 0 || v === 1) ? 10 : 1;
    columnas.push({ col: c, letra: colLetra(c), cab: cab || grupo, grupo, n: valores.length, tipo, ev, escala });
  }
  // Arte: PP (prueba práctica) y PE (prueba escrita) van sobre 5 y se suman en una nota de examen sobre 10.
  for (let i = 0; i < columnas.length - 1; i++) {
    const a = columnas[i], b = columnas[i + 1];
    if (/^(PP|PE)$/i.test(a.cab) && /^(PP|PE)$/i.test(b.cab) && a.cab.toUpperCase() !== b.cab.toUpperCase() && a.ev === b.ev) {
      const k = `${a.letra}${b.letra}`;
      for (const c of [a, b]) { c.max = 5; c.suma = k; c.tipo = 'examen'; c.escala = 1; }
      i++;
    }
  }
  return { fCab, colNom, alumnos, columnas };
}
export const aNumero = v => typeof v === 'number' ? v : (typeof v === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(v) ? Number(v.replace(',', '.')) : null);
