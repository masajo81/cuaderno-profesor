// Cifrado AES-256-GCM con clave derivada de la contraseña (PBKDF2-SHA256).
// El formato es compatible con las pruebas de la Fase 0.
const te = new TextEncoder(), td = new TextDecoder();
const ITER = 250000;

export function b64(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s) {
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

let PASS = null;          // contraseña en memoria solo mientras la app está desbloqueada
let SALT = null;          // sal de esta sesión (se reutiliza para no recalcular la clave en cada guardado)
const cache = new Map();  // sal -> CryptoKey

// Una contraseña nueva invalida la clave de recuperación (cifraba la anterior)
export function setPassword(p) { if (p !== PASS) REC = null; PASS = p; SALT = null; cache.clear(); }
export function clearPassword() { PASS = null; SALT = null; REC = null; cache.clear(); }
export const unlocked = () => PASS !== null;

async function derive(pass, saltB64) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: ITER, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function keyFor(saltB64, pass = PASS) {
  if (pass !== PASS) return derive(pass, saltB64);
  if (!cache.has(saltB64)) cache.set(saltB64, await derive(pass, saltB64));
  return cache.get(saltB64);
}

export async function encrypt(obj) {
  if (!PASS) throw new Error('La app está bloqueada.');
  if (!SALT) SALT = b64(crypto.getRandomValues(new Uint8Array(16)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(SALT), te.encode(JSON.stringify(obj)));
  return JSON.stringify({ formato: 'cuaderno-cifrado', v: 1, salt: SALT, iv: b64(iv), ct: b64(ct), ...(REC ? { rec: REC } : {}) });
}

// ---------- Clave de recuperación ----------
// Un código aleatorio de 25 letras y números (~125 bits) cifra una copia de la contraseña. Viaja dentro de
// cada archivo cifrado (campo «rec»). Sin el código no sirve de nada; con él se recupera la contraseña.
let REC = null;
const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin 0/O ni 1/I
export const normalizarCodigo = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const tieneRecuperacion = () => !!REC;
export function fijarRecuperacion(rec) { REC = rec?.salt && rec?.ct ? rec : null; }
// La «rec» de un archivo cifrado (se lee sin contraseña)
export function recDe(txt) { try { return JSON.parse(txt).rec || null; } catch { return null; } }
export async function crearRecuperacion() {
  if (!PASS) throw new Error('La app está bloqueada.');
  const r = crypto.getRandomValues(new Uint8Array(25));
  const codigo = [...r].map(x => ALFA[x % 32]).join('');
  const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(codigo, salt), te.encode(PASS));
  REC = { salt, iv: b64(iv), ct: b64(ct) };
  return codigo.match(/.{5}/g).join('-');
}
// Devuelve la contraseña a partir del código. Lanza Error('codigo') si no es el correcto.
export async function recuperarPass(rec, codigo) {
  if (!rec) throw new Error('sin-rec');
  try { return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, await derive(normalizarCodigo(codigo), rec.salt), unb64(rec.ct))); }
  catch { throw new Error('codigo'); }
}

// Devuelve el objeto descifrado. Lanza Error('contraseña') si la contraseña no es la correcta.
export async function decrypt(txt, pass = PASS) {
  let o;
  try { o = JSON.parse(txt); } catch { throw new Error('El archivo no es del Cuaderno.'); }
  if (o.formato !== 'cuaderno-cifrado') throw new Error('El archivo no es del Cuaderno.');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await keyFor(o.salt, pass), unb64(o.ct));
    return JSON.parse(td.decode(pt));
  } catch { throw new Error('contraseña'); }
}
