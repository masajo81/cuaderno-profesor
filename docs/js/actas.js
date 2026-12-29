// Lector del «Acta de evaluación» de Stilus (PDF de JasperReports, texto WinAnsi).
// Se lee solo en este dispositivo: nada sale del navegador.
//  Página de notas: «Nº · Apellidos, Nombre · EF · FILO · LCL1 · COD nota · COD nota …»
//  Página de competencias: «Apellidos y Nombre · 8 competencias clave»

export const MATERIAS_BACH = {
  EF: 'Educación Física', FILO: 'Filosofía', LCL1: 'Lengua Castellana y Literatura I', ING1: 'Inglés I',
  HMC: 'Historia del Mundo Contemporáneo', LAT1: 'Latín I', GRI1: 'Griego I', MCS1: 'Matemáticas Aplicadas a las CC. SS. I',
  ECO: 'Economía', LIUN: 'Literatura Universal', FR21: 'Francés (2.ª lengua extranjera) I', TIC1: 'Tecnologías de la Información y la Comunicación I',
  REC: 'Religión Católica'
};
// Materias que no cuentan para la nota media (Religión, como en el cálculo oficial de Bachillerato).
export const SIN_MEDIA = new Set(['REC']);

async function inflar(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Texto de una cadena PDF literal: \( \) \\ \n \ddd
function cadena(s) {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3}|\r?\n)/g, (m, c) => {
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
    return { n: '\n', r: '', t: ' ', b: '', f: '', '(': '(', ')': ')', '\\': '\\' }[c] ?? '';
  });
}

// Devuelve las páginas como listas de {x, y, s}
async function paginas(buf) {
  const u8 = new Uint8Array(buf), win = new TextDecoder('windows-1252'), txt = win.decode(u8);
  const pags = [];
  const re = /<<((?:(?!>>)[\s\S])*?\/FlateDecode(?:(?!>>)[\s\S])*?)>>\s*stream\r?\n/g;
  let m;
  while ((m = re.exec(txt))) {
    const ini = m.index + m[0].length;
    let len = null; const lm = m[1].match(/\/Length\s+(\d+)(\s+\d+\s+R)?/);
    if (lm && !lm[2]) len = Number(lm[1]);
    else if (lm) { const r = txt.match(new RegExp(`\\b${lm[1]}\\s+0\\s+obj\\s*(\\d+)`)); if (r) len = Number(r[1]); }
    if (len == null) { len = txt.indexOf('endstream', ini) - ini; }
    let c;
    try { c = win.decode(await inflar(u8.subarray(ini, ini + len))); } catch { try { c = win.decode(await inflar(u8.subarray(ini, txt.indexOf('endstream', ini)).subarray(0, -2))); } catch { continue; } }
    if (!/\bBT\s/.test(c)) continue;
    const items = [];
    for (const bt of c.matchAll(/(?:^|\s)BT\s([\s\S]*?)\sET(?=\s|$)/g)) {
      const t = bt[1].match(/(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+Tm/);
      if (!t) continue;
      const s = [...bt[1].matchAll(/\(((?:\\[\s\S]|[^\\)])*)\)\s*Tj/g)].map(x => cadena(x[1])).join('').trim();
      if (s) items.push({ x: Number(t[5]), y: Number(t[6]), s });
    }
    pags.push(items);
  }
  return pags;
}

const esNum = s => /^\d{1,2}([.,]\d+)?$/.test(s);
const num = s => Number(String(s).replace(',', '.'));

export async function leerActa(file) {
  const pags = await paginas(await file.arrayBuffer());
  if (!pags.length) throw new Error('No encuentro texto en el PDF. ¿Es el acta de evaluación de Stilus?');
  const todo = pags.flat().map(i => i.s).join(' \n ');
  const ev = /Primera Evaluaci/i.test(todo) ? 1 : /Segunda Evaluaci/i.test(todo) ? 2 : /Tercera Evaluaci/i.test(todo) ? 3 : /(Final|Ordinaria)/i.test(todo) ? 4 : null;
  const grupo = (todo.match(/Grupo:\s*([A-Za-z0-9º]+)/) || [])[1] || '';
  const alumnos = new Map();   // clave: nombre tal cual
  const filas = items => {
    // filas: número de orden (x < 40) + nombre con coma (x < 200) a la misma altura
    const ords = items.filter(i => i.x < 40 && /^\d{1,3}$/.test(i.s));
    return ords.map(o => {
      const nombre = items.find(i => Math.abs(i.y - o.y) < 3 && i.x >= 35 && i.x < 200 && i.s.includes(','));
      return nombre ? { orden: Number(o.s), nombre: nombre.s, y: o.y, celdas: items.filter(i => Math.abs(i.y - o.y) < 3 && i.x >= 190) } : null;
    }).filter(Boolean);
  };
  const al = f => { if (!alumnos.has(f.nombre)) alumnos.set(f.nombre, { orden: f.orden, nombre: f.nombre, notas: {}, comps: {} }); return alumnos.get(f.nombre); };
  const materias = new Set(); let competencias = [];
  for (const items of pags) {
    const cods = items.filter(i => i.s === 'COD');
    if (cods.length) {
      const hy = cods[0].y, codX = cods.map(c => c.x).sort((a, b) => a - b);
      const comunes = items.filter(i => Math.abs(i.y - hy) < 3 && i.s !== 'COD' && i.x < codX[0] - 10 && /^[A-Z0-9]{2,6}$/.test(i.s));
      for (const f of filas(items)) {
        const a = al(f);
        for (const h of comunes) {
          const c = f.celdas.find(c => Math.abs(c.x - h.x) < 20 && esNum(c.s));
          if (c) { a.notas[h.s] = num(c.s); materias.add(h.s); }
        }
        codX.forEach((x, k) => {
          const cod = f.celdas.find(c => Math.abs(c.x - x) < 16 && /^[A-Z0-9]{2,6}$/.test(c.s) && !esNum(c.s));
          if (!cod) return;
          const fin = codX[k + 1] ?? Infinity;
          const nota = f.celdas.find(c => c.x > x + 15 && c.x < fin - 10 && c !== cod);
          if (nota) { a.notas[cod.s] = esNum(nota.s) ? num(nota.s) : nota.s; materias.add(cod.s); }
        });
      }
      continue;
    }
    const cab = items.find(i => /^Apellidos y Nombre$/i.test(i.s));
    if (cab && items.some(i => /Ling[üu][íi]stica|Ciudadana|Digital/i.test(i.s))) {
      const etiquetas = items.filter(i => Math.abs(i.y - cab.y) < 8 && i.x > cab.x + 60).sort((a, b) => a.x - b.x).map(i => i.s);
      competencias = etiquetas;
      for (const f of filas(items)) {
        const a = al(f);
        f.celdas.filter(c => esNum(c.s)).sort((p, q) => p.x - q.x).forEach((c, k) => { if (etiquetas[k]) a.comps[etiquetas[k]] = num(c.s); });
      }
    }
  }
  if (!alumnos.size) throw new Error('No reconozco la tabla de notas del acta.');
  const orden = ['EF', 'FILO', 'LCL1'];
  return { ev, grupo, materias: [...materias].sort((a, b) => ((orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99)) || a.localeCompare(b)), competencias, alumnos: [...alumnos.values()].sort((a, b) => a.orden - b.orden) };
}

// Resumen de un alumno: suspensas (nota < 5, notas oficiales enteras), media (sin Religión)
export function resumenNotas(notas = {}) {
  const v = Object.entries(notas).filter(([, n]) => typeof n === 'number');
  const susp = v.filter(([, n]) => n < 5).map(([m]) => m);
  const cm = v.filter(([m]) => !SIN_MEDIA.has(m)).map(([, n]) => n);
  return { suspensas: susp.length, materias: susp, media: cm.length ? cm.reduce((a, b) => a + b, 0) / cm.length : null };
}

// ======================================================================
// Informe «Faltas de grupo por materia» de Stilus (PDF).
// Por alumno: nombre (1.ª línea) y apellidos (líneas siguientes); por materia, «I-J-R»
// (injustificadas-justificadas-retrasos) y debajo el % de faltas. Las materias que no caben
// salen en páginas aparte (p. ej. FR21) con el nombre desplazado a la derecha.
// ======================================================================
export async function leerInformeFaltas(file) {
  const pags = await paginas(await file.arrayBuffer());
  if (!pags.some(p => p.some(i => /Informe de faltas/i.test(i.s)))) throw new Error('No parece el informe «Faltas de grupo por materia» de Stilus.');
  let grupo = '', desde = null, hasta = null;
  const al = new Map(), materias = new Set();
  const fecha = s => { const r = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); return r ? `${r[3].length === 2 ? '20' + r[3] : r[3]}-${r[2].padStart(2, '0')}-${r[1].padStart(2, '0')}` : null; };
  for (const it of pags) {
    const per = it.find(i => /\d{1,2}\/\d{1,2}\/\d{2,4}\s+a\s+\d{1,2}\/\d{1,2}\/\d{2,4}/.test(i.s));
    if (per) { const [a, b] = per.s.split(/\s+a\s+/); desde = fecha(a); hasta = fecha(b); }
    const gr = it.find(i => /^[^:]{1,12}:/.test(i.s) && i.x < 60 && !/Informe/i.test(i.s));
    if (gr && !grupo) grupo = gr.s.split(':')[0].trim();
    // fila de cabecera: la altura con más siglas de materia
    // (las siglas están por encima de todas las cifras «I-J-R»; así un nombre en mayúsculas no se confunde con una materia)
    const maxV = Math.max(...it.filter(i => /^\d+-\d+-\d+$/.test(i.s)).map(i => i.y));
    const sig = it.filter(i => /^[A-Z]{2,5}\d{0,2}$/.test(i.s) && i.y > maxV + 5 && i.y < 520);
    const porY = {}; for (const i of sig) (porY[i.y.toFixed(0)] ||= []).push(i);
    const cabY = Object.entries(porY).sort((a, b) => Number(a[0]) - Number(b[0]))[0];
    if (!cabY) continue;
    const cols = cabY[1].map(i => ({ code: i.s, x: i.x })), yCab = Number(cabY[0]);
    cols.forEach(c => c.code !== 'TOTAL' && materias.add(c.code));
    const vals = it.filter(i => /^\d+-\d+-\d+$/.test(i.s) && i.y < yCab);
    const filasY = [...new Set(vals.map(v => v.y.toFixed(1)))].map(Number).sort((a, b) => b - a);
    const textos = it.filter(i => i.y < yCab && i.y > 40 && /\p{L}/u.test(i.s) && i.x < cols.reduce((m, c) => Math.min(m, c.x), 999) - 15);
    for (const y of filasY) {
      const lin = textos.filter(t => t.y <= y + 1 && t.y > y - 38).sort((a, b) => b.y - a.y);
      if (!lin.length) continue;
      const nombre = lin.filter(t => Math.abs(t.y - y) < 1).map(t => t.s).join(' ');
      const apellidos = lin.filter(t => Math.abs(t.y - y) >= 1).map(t => t.s).join(' ');
      const clave = `${apellidos}, ${nombre}`;
      const reg = al.get(clave) || { nombre: clave, materias: {}, total: null };
      for (const v of vals.filter(v => Math.abs(v.y - y) < 1)) {
        const c = cols.reduce((m, c) => Math.abs(c.x - v.x) < Math.abs(m.x - v.x) ? c : m, cols[0]);
        if (Math.abs(c.x - v.x) > 25) continue;
        const [I, J, R] = v.s.split('-').map(Number);
        const pct = it.find(p => /^\d+%$/.test(p.s) && Math.abs(p.y - (y - 20)) < 3 && Math.abs(p.x - v.x) < 15);
        const d = { I, J, R, pct: pct ? Number(pct.s.replace('%', '')) : null };
        if (c.code === 'TOTAL') reg.total = d; else reg.materias[c.code] = d;
      }
      al.set(clave, reg);
    }
  }
  if (!al.size) throw new Error('No se han encontrado alumnos en el informe.');
  return { grupo, desde, hasta, materias: [...materias], alumnos: [...al.values()] };
}

// ---------------- Stilus: «Resumen de incidencias de comportamiento» (PDF) ----------------
// Una página (o más) por alumno: «Apellidos, Nombre (grupo)» arriba; cada incidencia es un bloque
// que empieza en «Incidencia» (tipo y fecha), sigue con los hechos y la gravedad, «Materia» (sigla y profesor)
// y «Medida» (corrección, detalle y periodo). Todo se lee en este dispositivo.
export async function leerIncidencias(file) {
  const pags = await paginas(await file.arrayBuffer());
  if (!pags.some(p => p.some(i => /Resumen de incidencias/i.test(i.s)))) throw new Error('No parece el «Resumen de incidencias de comportamiento» de Stilus.');
  const fecha = s => { const r = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); return r ? `${r[3].length === 2 ? '20' + r[3] : r[3]}-${r[2].padStart(2, '0')}-${r[1].padStart(2, '0')}` : null; };
  const al = new Map();
  for (const it of pags) {
    const cab = it.find(i => i.x < 40 && i.y > 730 && i.y < 790 && /,/.test(i.s));
    if (!cab) continue;
    const m = cab.s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    const nombre = (m ? m[1] : cab.s).trim(), grupo = m ? m[2].trim() : '';
    const reg = al.get(nombre) || { nombre, grupo, incidencias: [] };
    const anclas = it.filter(i => /^Incidencia$/i.test(i.s)).sort((a, b) => b.y - a.y);
    anclas.forEach((a, k) => {
      const y0 = a.y, yFin = anclas[k + 1]?.y ?? 40;
      const blq = it.filter(i => i.y <= y0 + 3 && i.y > yFin + 3);
      const en = (y, x1, x2, tol = 2) => blq.filter(i => Math.abs(i.y - y) <= tol && i.x >= x1 && i.x < x2).sort((p, q) => p.x - q.x).map(i => i.s).join(' ').trim();
      const fec = fecha(en(y0, 440, 600, 3));
      const tipo = en(y0, 80, 440);
      const mat = blq.find(i => /^Materia$/i.test(i.s) && i.y < y0);
      const med = blq.find(i => /^Medida$/i.test(i.s) && i.y < y0);
      const yMat = mat ? mat.y : y0 - 70;
      const grav = blq.filter(i => i.x > 470 && i.y < y0 - 10 && i.y > yMat + 5).map(i => i.s).join(' ').trim();
      const hechos = blq.filter(i => i.x >= 45 && i.x < 470 && i.y < y0 - 10 && i.y > yMat + 5).sort((p, q) => q.y - p.y || p.x - q.x)
        .map(i => i.s).join(' ').replace(/^\S+:?\s{2,}/, '').trim();
      const materia = mat ? en(mat.y, 80, 140) : '';
      const profesor = mat ? en(mat.y, 200, 430, 3) : '';
      let medida = '', detalle = '', desde = null, hasta = null;
      if (med) {
        medida = en(med.y, 100, 600);
        const sig = blq.filter(i => i.y < med.y - 5 && i.y > med.y - 60 && i.x >= 100 && i.x < 200).sort((p, q) => q.y - p.y);
        for (const s of sig) { const r = s.s.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/); if (r) { desde = fecha(r[1]); hasta = fecha(r[2]); } else if (!detalle) detalle = s.s.trim(); }
      }
      if (fec || hechos) reg.incidencias.push({ fecha: fec, tipo, hechos, gravedad: grav, materia, profesor, medida, detalle, desde, hasta });
    });
    al.set(nombre, reg);
  }
  const alumnos = [...al.values()].filter(a => a.incidencias.length);
  if (!alumnos.length) throw new Error('No encuentro incidencias en el PDF.');
  return { alumnos, total: alumnos.reduce((s, a) => s + a.incidencias.length, 0) };
}
