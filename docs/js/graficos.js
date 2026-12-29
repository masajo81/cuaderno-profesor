// Gráficos SVG ligeros (sin librerías): barras verticales, barras horizontales y líneas.
// Paleta categórica validada (orden fijo, nunca rotado); texto siempre en tintas de texto; un solo eje.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const esc = s => String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const num = (v, d = 1) => v == null ? '—' : Number(v).toFixed(d).replace('.', ',').replace(/,0$/, '');
// Barra con el extremo de datos redondeado (4px) y la base recta, anclada a la línea base
const barraV = (x, y, w, h, r = 4) => { r = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };
const barraH = (x, y, w, h, r = 4) => { r = Math.min(r, h / 2, w); return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`; };

// Barras verticales de una sola serie. cats: [{ label, v, tip }]
export function barras({ cats, max, alto = 190, ancho = 440, unidad = '', titulo = '' }) {
  const m = { t: 18, r: 8, b: 30, l: 30 }, W = ancho - m.l - m.r, H = alto - m.t - m.b;
  const top = max ?? Math.max(1, ...cats.map(c => c.v || 0));
  const paso = W / cats.length, bw = Math.min(46, paso * 0.62);
  const ticks = top <= 6 ? Array.from({ length: Math.ceil(top) + 1 }, (_, i) => i) : [0, Math.round(top / 2), Math.ceil(top)];
  return `<svg class="viz" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(titulo)}">
    ${ticks.map(t => { const y = m.t + H - H * t / top; return `<line class="grid" x1="${m.l}" x2="${ancho - m.r}" y1="${y}" y2="${y}"/><text class="ax" x="${m.l - 6}" y="${y + 4}" text-anchor="end">${t}</text>`; }).join('')}
    ${cats.map((c, i) => { const h = H * (c.v || 0) / top, x = m.l + paso * i + (paso - bw) / 2, y = m.t + H - h;
      return `<g class="mk"><title>${esc(c.tip || `${c.label}: ${num(c.v, 0)}${unidad}`)}</title><rect class="hit" x="${m.l + paso * i}" y="${m.t}" width="${paso}" height="${H}"/>
        ${h > 0 ? `<path d="${barraV(x, y, bw, h)}" fill="var(--s1)"/>` : ''}<text class="val" x="${x + bw / 2}" y="${y - 5}" text-anchor="middle">${num(c.v, 0)}${unidad}</text>
        <text class="ax" x="${x + bw / 2}" y="${alto - 10}" text-anchor="middle">${esc(c.label)}</text></g>`; }).join('')}
    <line class="base" x1="${m.l}" x2="${ancho - m.r}" y1="${m.t + H}" y2="${m.t + H}"/></svg>`;
}

// Barras horizontales (una serie) con línea de referencia opcional. items: [{ label, v, tip }]
export function barrasH({ items, max = 10, ref = null, ancho = 440, fila = 26, unidad = '', titulo = '', dec = 1 }) {
  const lw = Math.min(170, Math.max(60, ...items.map(i => String(i.label).length * 6.6))), m = { t: 8, r: 44, b: 22, l: lw + 8 };
  const W = ancho - m.l - m.r, alto = m.t + m.b + fila * items.length, bh = Math.min(14, fila - 10);
  const xOf = v => m.l + W * Math.max(0, Math.min(v, max)) / max;
  return `<svg class="viz" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(titulo)}">
    ${[0, max / 2, max].map(t => `<line class="grid" x1="${xOf(t)}" x2="${xOf(t)}" y1="${m.t}" y2="${alto - m.b}"/><text class="ax" x="${xOf(t)}" y="${alto - 6}" text-anchor="middle">${num(t, 0)}${unidad}</text>`).join('')}
    ${items.map((it, i) => { const y = m.t + fila * i + (fila - bh) / 2, w = xOf(it.v || 0) - m.l;
      return `<g class="mk"><title>${esc(it.tip || `${it.label}: ${num(it.v, dec)}${unidad}`)}</title><rect class="hit" x="0" y="${m.t + fila * i}" width="${ancho}" height="${fila}"/>
        <text class="lab" x="${m.l - 8}" y="${y + bh - 3}" text-anchor="end">${esc(it.label)}</text>
        ${it.v != null && w > 0 ? `<path d="${barraH(m.l, y, w, bh)}" fill="var(--s1)"/>` : ''}<text class="val" x="${m.l + Math.max(w, 0) + 5}" y="${y + bh - 3}">${num(it.v, dec)}${it.v != null ? unidad : ''}</text></g>`; }).join('')}
    <line class="base" x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${alto - m.b}"/>
    ${ref != null ? `<line class="ref" x1="${xOf(ref)}" x2="${xOf(ref)}" y1="${m.t - 4}" y2="${alto - m.b}"/>` : ''}</svg>`;
}

// Líneas: varias series sobre las mismas categorías (máx. 8, en el orden fijo de la paleta).
// series: [{ nombre, valores: [n|null], color? }]
export function lineas({ cats, series, min = 0, max = 10, ref = null, alto = 220, ancho = 460, titulo = '', unidad = '', paso = 1, fmtEje = null }) {
  const etiquetas = series.length <= 4;
  if (!Number.isFinite(min)) min = 0; if (!Number.isFinite(max) || max <= min) max = min + 1;   // evita NaN si no hay datos o todos son iguales
  series = series.map(s => ({ ...s, valores: s.valores.map(v => Number.isFinite(v) ? v : null) }));
  const m = { t: 14, r: etiquetas ? 96 : 14, b: 30, l: 30 }, W = ancho - m.l - m.r, H = alto - m.t - m.b;
  const xOf = i => m.l + (cats.length > 1 ? W * i / (cats.length - 1) : W / 2), yOf = v => m.t + H - H * (v - min) / (max - min);
  const col = (s, i) => s.color || SERIES[i % SERIES.length];
  const ends = series.map((s, i) => { const k = s.valores.map((v, j) => v != null ? j : -1).filter(j => j >= 0).at(-1); return k == null ? null : { i, y: yOf(s.valores[k]), x: xOf(k) }; }).filter(Boolean).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;   // evita solapes de etiquetas
  const leyenda = series.length > 1 ? `<div class="viz-ley">${series.map((s, i) => `<span><i style="background:${col(s, i)}"></i>${esc(s.nombre)}</span>`).join('')}</div>` : '';
  return leyenda + `<svg class="viz" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${esc(titulo)}">
    ${[min, (min + max) / 2, max].map(t => `<line class="grid" x1="${m.l}" x2="${m.l + W}" y1="${yOf(t)}" y2="${yOf(t)}"/><text class="ax" x="${m.l - 6}" y="${yOf(t) + 4}" text-anchor="end">${fmtEje ? fmtEje(t) : num(t, 0) + unidad}</text>`).join('')}
    ${ref != null ? `<line class="ref" x1="${m.l}" x2="${m.l + W}" y1="${yOf(ref)}" y2="${yOf(ref)}"/>` : ''}
    ${cats.map((c, i) => i % paso ? '' : `<text class="ax" x="${xOf(i)}" y="${alto - 10}" text-anchor="middle">${esc(c)}</text>`).join('')}
    ${series.map((s, i) => { const pts = s.valores.map((v, j) => v == null ? null : [xOf(j), yOf(v), v, j]);
      const tramos = []; let cur = []; for (const p of pts) { if (p) cur.push(p); else if (cur.length) { tramos.push(cur); cur = []; } } if (cur.length) tramos.push(cur);
      return `<g>${tramos.map(t => `<polyline fill="none" stroke="${col(s, i)}" stroke-width="2" stroke-linejoin="round" points="${t.map(p => p[0] + ',' + p[1]).join(' ')}"/>`).join('')}
        ${pts.filter(Boolean).map(p => `<g class="mk"><title>${esc(`${s.nombre} · ${cats[p[3]]}: ${num(p[2], 2)}${unidad}`)}</title><circle class="hit" cx="${p[0]}" cy="${p[1]}" r="11"/><circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${col(s, i)}" stroke="var(--surf)" stroke-width="2"/></g>`).join('')}</g>`; }).join('')}
    ${etiquetas ? ends.map(e => `<text class="lab" x="${e.x + 9}" y="${e.y + 4}">${esc(series[e.i].nombre)}</text>`).join('') : ''}
    <line class="base" x1="${m.l}" x2="${m.l + W}" y1="${m.t + H}" y2="${m.t + H}"/></svg>`;
}

// Tabla de datos que acompaña a cada gráfico (accesibilidad y Excel)
export function tablaDatos(cab, filas, titulo = 'Ver los datos') {
  return `<details class="viz-tabla"><summary class="small">${esc(titulo)}</summary><table class="tabla"><thead><tr>${cab.map((c, i) => `<th class="${i ? '' : 'izq'}">${esc(c)}</th>`).join('')}</tr></thead><tbody>
    ${filas.map(f => `<tr>${f.map((v, i) => `<td class="${i ? '' : 'izq'}">${typeof v === 'number' ? num(v, 2) : esc(v ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
}
