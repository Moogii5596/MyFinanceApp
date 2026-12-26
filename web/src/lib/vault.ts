/** Төхөөрөмж дээрх шифрлэлт. Нууц үг, сэргээх код, тайлсан мэдээлэл серверт очихгүй. */
type Bytes = Uint8Array<ArrayBuffer>;
const ROUNDS = 600_000;
const enc = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));

export function toB64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const cleanName = (s: string) => s.normalize('NFKC').trim().toLowerCase();
export const validName = (s: string) => /^[\p{L}\p{N}._-]{3,40}$/u.test(cleanName(s));

/** Нууцаас хоёр тусдаа түлхүүр гаргана: auth-ийг серверт өгч таниулна, wrap нь төхөөрөмжөөс гарахгүй. */
export async function derive(name: string, secret: string) {
  const salt = await crypto.subtle.digest('SHA-256', enc(`minii-sankhuu|${cleanName(name)}`));
  const base = await crypto.subtle.importKey('raw', enc(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, 256);
  const root = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveBits']);
  const part = async (info: string) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc(info) }, root, 256));
  return { auth: toB64(await part('auth')), wrap: await part('wrap') };
}

const aes = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(key: Bytes, data: Bytes) {
  const iv = random(12), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(key), data));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return toB64(out);
}
export async function open(key: Bytes, sealed: string): Promise<Bytes> {
  const b = fromB64(sealed);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, await aes(key), b.subarray(12)));
}

const pipe = async (b: Bytes, through: CompressionStream | DecompressionStream): Promise<Bytes> => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(through)).arrayBuffer());
export const sealText = async (key: Bytes, text: string) => seal(key, await pipe(enc(text), new CompressionStream('gzip')));
export const openText = async (key: Bytes, sealed: string) => new TextDecoder().decode(await pipe(await open(key, sealed), new DecompressionStream('gzip')));

export const newKey = () => random(32);
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 100 битийн сэргээх код. Андуурагддаг I, L, O, U үсэг ороогүй. */
export const newRecoveryCode = () => Array.from(random(20), (b) => ALPHABET[b % 32]).join('').replace(/.{5}(?=.)/g, '$&-');
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
