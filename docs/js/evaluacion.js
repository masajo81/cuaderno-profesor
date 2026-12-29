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
// Rúbrica del cuaderno como rúbrica estándar (criterios con descriptores por nivel: d[nivel-1]).
export const RUB_CUADERNO = { id: 'cuaderno', nombre: 'Cuaderno (4 criterios)', niveles: 4, fija: true, criterios: RUBRICA.map(k => ({ k: k.k, peso: 1, d: k.d })) };
export const rubricas = () => [RUB_CUADERNO, ...M.all('rubricas').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))];
export const rubricaPorId = id => id === 'cuaderno' ? RUB_CUADERNO : M.get('rubricas', id);
export const rubricaDe = p => p?.rubrica ? (rubricaPorId(p.rubrica) || null) : p?.tipo === 'cuaderno' ? RUB_CUADERNO : null;
// Nota sobre 10: suma de (nivel × peso) / (nivel máximo × suma de pesos) × 10. Solo si están todos los criterios puntuados.
export function notaRubrica(rub, R = RUB_CUADERNO) {
  if (!R || !rub || rub.length < R.criterios.length) return null;
  let s = 0, m = 0;
  for (const [i, c] of R.criterios.entries()) { const v = rub[i]; if (!(v >= 1 && v <= R.niveles)) return null; const w = Number(c.peso) || 1; s += v * w; m += R.niveles * w; }
  return Math.round(s * 10 / m * 100) / 100;
}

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
export const bruto = c => c == null ? null : c.np ? 0 : c.rub ? notaRubrica(c.rub, rubricaDe(M.get('pruebas', c.prueba))) : (typeof c.nota === 'number' ? c.nota : null);
// Valor normalizado sobre 10
export const valor = c => { const b = bruto(c); if (b == null) return null; const p = M.get('pruebas', c.prueba); return c.rub ? b : b * 10 / maxDe(p); };
// Agrupa las pruebas que se suman (mismo «suma») en una sola nota sobre 10.
// Devuelve [{ id, tipo, criterios, partes:[pruebas] }]
// Criterios de una prueba (los marcados o, si no, los del mapa de la programación: competencias.js).
let critDe = p => p.criterios || [];
export const usarCriterios = fn => { critDe = fn; };
export function unidadesDeNota(pruebas) {
  const grupos = new Map();
  for (const p of pruebas) { const k = p.suma ? 'suma:' + p.suma : p.id; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); }
  return [...grupos.values()].map(ps => ({ id: ps[0].id, tipo: ps.find(p => p.tipo === 'examen')?.tipo || ps[0].tipo, criterios: [...new Set(ps.flatMap(p => critDe(p)))], partes: ps }));
}
// Nota sobre 10 de una unidad (prueba sola o suma de partes). Si falta alguna parte, provisional con las que hay.
export function valorUnidad(u, alumno) {
  let s = 0, m = 0, alguna = false;
  for (const p of u.partes) { const b = bruto(calif(p.id, alumno)); if (b == null) continue; alguna = true; s += calif(p.id, alumno)?.rub ? b * maxDe(p) / 10 : b; m += maxDe(p); }
  return alguna ? s * 10 / m : null;
}

export function ponderacion(clase, ev) {
  const p = M.get('ponderacion', `${clase}|${ev}`);
  if (p) return p.pesos;
  const cl = M.get('clases', clase), cod = M.get('materias', cl?.materia)?.codigo;
  if (!pesosDeSerie(cl?.curso)) return {};   // quien empieza de cero: sin pesos hasta que los ponga
  return { ...(POR_DEFECTO[cod] || { examen: 70, cuaderno: 20, practica: 10 }) };
}
// Los pesos de serie (los de tus programaciones) no se aplican a un cuaderno empezado de cero
export const pesosDeSerie = curso => M.get('cursos', curso)?.pesosDeSerie !== false;
export const sinPonderacion = (clase, ev) => !Object.values(ponderacion(clase, ev)).some(v => Number(v) > 0);
export const guardarPonderacion = (clase, ev, pesos) => M.put('ponderacion', { id: `${clase}|${ev}`, clase, ev, pesos });

// Escala de calificación del curso (se cambia en Ajustes). SU marca el aprobado.
export const ESCALA_DEF = { SU: 4.6, BI: 5.6, NT: 6.6, SB: 8.6 };
let ESC = { ...ESCALA_DEF };
export const escala = () => ESC;
export const fijarEscala = e => { ESC = { ...ESCALA_DEF, ...(e || {}) }; };
export const aprueba = n => n != null && n >= ESC.SU;
export const CALIF = n => n == null ? '' : n >= ESC.SB ? 'SB' : n >= ESC.NT ? 'NT' : n >= ESC.BI ? 'BI' : n >= ESC.SU ? 'SU' : 'IN';
const media = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
export const r2 = n => n == null ? null : Math.round(n * 100) / 100;

// Nota de una evaluación por instrumentos (como en tus Excel). Si falta algún tipo, se reparte su peso.
export function notaEval(clase, ev, alumno, pruebas = pruebasDe(clase, ev)) {
  const pesos = ponderacion(clase, ev), porTipo = {};
  for (const u of unidadesDeNota(pruebas)) { const v = valorUnidad(u, alumno); if (v != null) (porTipo[u.tipo] ||= []).push(v); }
  let suma = 0, w = 0; const medias = {};
  const igual = !Object.values(pesos).some(v => Number(v) > 0);   // sin ponderación: cada instrumento pesa lo mismo
  for (const [t, vs] of Object.entries(porTipo)) { medias[t] = media(vs); const pw = igual ? 1 : Number(pesos[t]) || 0; if (pw) { suma += medias[t] * pw; w += pw; } }
  const calc = w ? r2(suma / w) : null, d = decisionDe(clase, ev, alumno, calc);
  return { nota: d ? notaSuspensa(calc) : calc, medias, calculada: calc, suspende: !!d, motivo: d?.motivo || '' };
}
// Decisión del profesor: suspender aunque la nota llegue al aprobado de la escala (p. ej., 4,6 a 4,99).
// La nota pasa a la entera de suspenso (máximo 4); se guarda la calculada y el motivo. ev = 0: nota final.
export const idDecision = (clase, ev, alumno) => `${clase}|${ev}|${alumno}`;
export const decisionDe = (clase, ev, alumno, calc) => { if (calc == null || !aprueba(calc)) return null; const d = M.get('decisiones', idDecision(clase, ev, alumno)); return d?.suspende ? d : null; };
export const notaSuspensa = n => Math.min(4, Math.floor(n));
// Nota por criterios (programación): media de las pruebas de cada criterio, ponderada con su peso.
export function notaCriterios(clase, alumno, criterios, ev = null) {
  const us = unidadesDeNota(pruebasDe(clase, ev)).filter(u => u.criterios.length);
  const porCrit = {};
  for (const u of us) { const v = valorUnidad(u, alumno); if (v == null) continue; for (const c of u.criterios) (porCrit[c] ||= []).push(v); }
  let s = 0, w = 0; const det = {};
  for (const c of criterios || []) { const m = media(porCrit[c.id] || []); if (m == null) continue; det[c.id] = r2(m); s += m * (c.peso || 0); w += (c.peso || 0); }
  return { nota: w ? r2(s / w) : null, det };
}
export function notaFinalInfo(clase, alumno) {
  const ns = [1, 2, 3].map(ev => notaEval(clase, ev, alumno).nota).filter(n => n != null);
  const calc = ns.length ? r2(media(ns)) : null, d = decisionDe(clase, 0, alumno, calc);
  return { nota: d ? notaSuspensa(calc) : calc, calculada: calc, suspende: !!d, motivo: d?.motivo || '' };
}
export const notaFinal = (clase, alumno) => notaFinalInfo(clase, alumno).nota;

// ======================================================================
// Lector mínimo de .xlsx (ZIP + XML) en el navegador. Nada sale del dispositivo.
// ======================================================================
async function inflar(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const s = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function leerZip(buf) {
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

// ---------- Colores de celda (relleno o, si no hay, color de letra) → familia: azul, verde… ----------
const INDEXADOS = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');
export function familiaColor(hex) {
  if (!hex) return null;
  const n = parseInt(hex.slice(-6), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 0.08 || l > 0.96) return null;                       // blanco, negro o gris: sin color
  let hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hue = (hue * 60 + 360) % 360;
  return hue < 20 || hue >= 330 ? 'rojo' : hue < 70 ? 'amarillo' : hue < 165 ? 'verde' : hue < 265 ? 'azul' : 'morado';
}
async function leerEstilos(z) {
  if (!z['xl/styles.xml']) return () => null;
  const st = xml(await z['xl/styles.xml']());
  let tema = [];
  if (z['xl/theme/theme1.xml']) {
    const cs = xml(await z['xl/theme/theme1.xml']()).getElementsByTagNameNS('*', 'clrScheme')[0];
    const v = cs ? [...cs.children].map(e => e.firstElementChild?.getAttribute('val') && e.firstElementChild.localName === 'srgbClr' ? e.firstElementChild.getAttribute('val') : e.firstElementChild?.getAttribute('lastClr')) : [];
    tema = [v[1], v[0], v[3], v[2], ...v.slice(4)];               // Excel: 0 lt1, 1 dk1, 2 lt2, 3 dk2, 4… acentos
  }
  const hexDe = el => !el ? null : el.getAttribute('rgb') || (el.hasAttribute('theme') ? tema[Number(el.getAttribute('theme'))] : null) || (el.hasAttribute('indexed') ? INDEXADOS[Number(el.getAttribute('indexed'))] : null);
  const hijos = (tag, sub) => [...(st.getElementsByTagName(tag)[0]?.getElementsByTagName(sub) || [])];
  const rellenos = hijos('fills', 'fill').map(f => { const p = f.getElementsByTagName('patternFill')[0]; return p && p.getAttribute('patternType') && p.getAttribute('patternType') !== 'none' ? familiaColor(hexDe(p.getElementsByTagName('fgColor')[0])) : null; });
  const fuentes = hijos('fonts', 'font').map(f => familiaColor(hexDe(f.getElementsByTagName('color')[0])));
  const xfs = hijos('cellXfs', 'xf').map(x => rellenos[Number(x.getAttribute('fillId') || 0)] || fuentes[Number(x.getAttribute('fontId') || 0)] || null);
  return s => xfs[Number(s)] || null;
}

export async function abrirExcel(file) {
  const z = await leerZip(await file.arrayBuffer());
  const colorDe = await leerEstilos(z);
  const ss = z['xl/sharedStrings.xml'] ? [...xml(await z['xl/sharedStrings.xml']()).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = xml(await z['xl/workbook.xml']()), rels = xml(await z['xl/_rels/workbook.xml.rels']());
  const relMap = {}; for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?xl\//, '');
  const hojas = [];
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const ruta = 'xl/' + relMap[rid];
    hojas.push({ nombre: s.getAttribute('name').trim(), leer: async () => {
      const d = xml(await z[ruta]()); const filas = {}, colores = {};
      Object.defineProperty(filas, 'colores', { value: colores, enumerable: false });
      for (const c of d.getElementsByTagName('c')) {
        const ref = c.getAttribute('r'), t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0];
        if (c.hasAttribute('s')) { const fam = colorDe(c.getAttribute('s')); if (fam) (colores[Number(ref.match(/\d+/)[0])] ||= {})[colNum(ref)] = fam; }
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
    // color de la fila: el de la celda del nombre o, si no tiene, el de las primeras columnas (Nº…)
    const cf = filas.colores?.[r] || {};
    const color = cf[colNom] || Object.entries(cf).filter(([c]) => Number(c) <= colNom).map(([, v]) => v)[0] || null;
    alumnos.push({ fila: r, nombre: n.trim(), color });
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
// ---------- Rúbrica desde un Word (.docx): busca la tabla «criterio | nivel… » ----------
export async function leerRubricaWord(file) {
  const z = await leerZip(await file.arrayBuffer());
  if (!z['word/document.xml']) throw new Error('No es un documento de Word (.docx).');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const d = xml(await z['word/document.xml']());
  const texto = el => [...el.getElementsByTagNameNS(W, 'p')].map(p => [...p.getElementsByTagNameNS(W, 't')].map(t => t.textContent).join('')).filter(Boolean).join('\n').trim();
  let mejor = null;
  for (const tbl of d.getElementsByTagNameNS(W, 'tbl')) {
    const filas = [...tbl.getElementsByTagNameNS(W, 'tr')].filter(tr => tr.parentNode === tbl).map(tr => [...tr.getElementsByTagNameNS(W, 'tc')].filter(tc => tc.parentNode === tr).map(texto));
    if (filas.length < 3) continue;
    const ancho = filas[0].length;
    if (ancho < 3 || ancho > 7) continue;
    const cuerpo = filas.slice(1).filter(f => f.length === ancho && f[0] && f.slice(1).filter(Boolean).length >= ancho - 2);
    if (cuerpo.length >= 2 && (!mejor || cuerpo.length * ancho > mejor.cuerpo.length * mejor.ancho)) mejor = { cab: filas[0], cuerpo, ancho };
  }
  if (!mejor) throw new Error('No encuentro una tabla de rúbrica (criterio + columnas de niveles).');
  const niveles = mejor.ancho - 1;
  // ¿columnas de mayor a menor nivel? (lo habitual: «4 · Excelente | 3 · Bien | …»)
  const nums = mejor.cab.slice(1).map(t => Number((t.match(/\d+/) || [])[0]));
  const desc = nums.every(n => n > 0) ? nums[0] > nums.at(-1) : true;
  const criterios = mejor.cuerpo.map(f => {
    const [k, ...rest] = f; const d = desc ? [...rest].reverse() : rest;
    return { k: k.split('\n')[0].replace(/^\d+[.)]\s*/, '').trim(), peso: 1, d };
  });
  const titulo = texto(d.getElementsByTagNameNS(W, 'body')[0]).split('\n')[0] || file.name.replace(/\.docx$/i, '');
  return { nombre: titulo.slice(0, 60), niveles, criterios };
}
export const aNumero = v => typeof v === 'number' ? v : (typeof v === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(v) ? Number(v.replace(',', '.')) : null);
