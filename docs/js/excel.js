// Exportar a Excel (.xlsx real) las tablas de la pantalla. Se genera en el navegador: nada sale del dispositivo.
// Cada tabla va a una hoja; los números («6,5», «7») se guardan como números.

const enc = new TextEncoder();
const xml = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

// CRC-32 para el ZIP
const TABLA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

// ZIP sin compresión (método «stored»): suficiente para un .xlsx
export function zip(archivos, tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
  const partes = [], central = []; let off = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const [nombre, texto] of archivos) {
    const nb = enc.encode(nombre), d = typeof texto === "string" ? enc.encode(texto) : texto, crc = crc32(d);
    const comun = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0)];
    const loc = new Uint8Array([...u32(0x04034b50), ...comun]);
    partes.push(loc, nb, d);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...comun, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += loc.length + nb.length + d.length;
  }
  const tam = central.reduce((s, x) => s + x.length, 0);
  const fin = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(archivos.length), ...u16(archivos.length), ...u32(tam), ...u32(off), ...u16(0)]);
  return new Blob([...partes, ...central, fin], { type: tipo });
}

const colLetra = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

// Texto visible de una celda (los campos de formulario aportan su valor)
function textoCelda(td) {
  const c = td.cloneNode(true);
  c.querySelectorAll('.no-imprimir, button, script, style').forEach(x => x.remove());
  const campos = td.querySelectorAll('input, select, textarea');
  if (campos.length) return [...campos].filter(x => x.type !== 'checkbox' && !x.closest('.no-imprimir')).map(x => x.tagName === 'SELECT' ? x.options[x.selectedIndex]?.text || '' : x.value).join(' ').trim();
  return (c.innerText ?? c.textContent).replace(/\s+/g, ' ').trim();
}

// Filas de una tabla HTML → matriz de celdas {v, cab}
function filasDe(tabla) {
  const out = [], ocupado = [];
  [...tabla.rows].forEach((tr, r) => {
    if (tr.classList.contains('no-imprimir')) return;
    const fila = out.length; out[fila] = out[fila] || []; let c = 0;
    for (const td of tr.cells) {
      if (td.classList.contains('no-imprimir')) continue;
      while (ocupado[fila]?.[c]) c++;
      const cs = td.colSpan || 1, rs = td.rowSpan || 1;
      out[fila][c] = { v: textoCelda(td), cab: td.tagName === 'TH' || tr.parentElement.tagName === 'THEAD' };
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) if (i || j) { (ocupado[fila + i] = ocupado[fila + i] || [])[c + j] = true; }
      c += cs;
    }
  });
  return out;
}

function hoja(filas) {
  const ancho = [];
  const rows = filas.map((f, r) => `<row r="${r + 1}">${(f || []).map((x, c) => {
    if (!x || x.v === '') return '';
    ancho[c] = Math.max(ancho[c] || 6, Math.min(50, x.v.length + 2));
    const ref = colLetra(c) + (r + 1), num = /^-?\d+(?:[.,]\d+)?$/.test(x.v);
    return num ? `<c r="${ref}"${x.cab ? ' s="1"' : ''}><v>${x.v.replace(',', '.')}</v></c>` : `<c r="${ref}" t="inlineStr"${x.cab ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(x.v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const cols = ancho.length ? `<cols>${ancho.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w || 8}" customWidth="1"/>`).join('')}</cols>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
}

// Nombre de hoja válido y único (máx. 31 caracteres, sin : \ / ? * [ ])
const nombreHoja = (t, usados) => { let b = (t || 'Hoja').replace(/[:\\/?*\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Hoja', n = b, i = 2; while (usados.has(n.toLowerCase())) n = `${b} ${i++}`; usados.add(n.toLowerCase()); return n; };

// Título de una tabla: el encabezado más cercano de su tarjeta
const tituloTabla = t => t.closest('.card, details')?.querySelector('h2, h3, summary')?.innerText?.trim() || '';

export function libro(tablas, titulo) {
  const usados = new Set();
  const hojas = tablas.map((t, i) => ({ nombre: nombreHoja(tituloTabla(t) || titulo, usados), xml: hoja(filasDe(t)) }));
  const W = 'http://schemas.openxmlformats.org/';
  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${W}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((h, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${W}package/2006/relationships"><Relationship Id="rId1" Type="${W}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${W}spreadsheetml/2006/main" xmlns:r="${W}officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${W}package/2006/relationships">${hojas.map((h, i) => `<Relationship Id="rId${i + 1}" Type="${W}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${W}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${W}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, h.xml])
  ]);
}

// Descarga las tablas visibles de un contenedor. Devuelve el número de tablas exportadas.
export function exportarVista(raiz, titulo) {
  const tablas = [...raiz.querySelectorAll('table')].filter(t => !t.closest('.no-imprimir') && t.rows.length);
  if (!tablas.length) return 0;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(libro(tablas, titulo));
  a.download = titulo.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return tablas.length;
}
