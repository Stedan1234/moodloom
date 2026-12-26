// Where uploaded bytes live. One small interface (save / read / remove /
// path) so the rest of the code never builds a filesystem path from anything
// user-influenced, and so a different backend (S3-compatible object storage)
// can replace this file later without touching the routes.
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config.js';

// Keys are always generated here: a UUID, an optional ".thumb", and an
// extension from a fixed set. Anything else is refused before it gets near
// the filesystem, including a key read back from the database.
const KEY_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(\.thumb)?\.[a-z0-9]{2,10}$/;

export function isValidKey(key) {
  return typeof key === 'string' && KEY_PATTERN.test(key);
}

export function newKey(ext, { thumbOf = null } = {}) {
  const cleanExt = String(ext).replace(/^\./, '').toLowerCase();
  if (!/^[a-z0-9]{2,10}$/.test(cleanExt)) throw new Error(`Bad extension: ${ext}`);
  if (thumbOf) return `${thumbOf.split('.')[0]}.thumb.${cleanExt}`;
  return `${crypto.randomUUID()}.${cleanExt}`;
}

export function filePath(key) {
  if (!isValidKey(key)) throw new Error('Invalid storage key');
  return path.join(config.uploadsDir, key);
}

// Links to stored files are signed and expire, so an address that leaks (a
// forwarded screenshot, browser history, a proxy log) stops working by itself.
// Expiry is rounded to a fixed window: everyone asking within the same twelve
// hours gets the same address, which keeps browser caching useful and stops
// the board's polling from seeing a "changed" URL every five seconds.
const URL_WINDOW_S = 12 * 60 * 60;
const urlKey = crypto.createHmac('sha256', config.jwtSecret).update('moodloom upload urls v1').digest();

function signature(key, expires) {
  return crypto.createHmac('sha256', urlKey).update(`${key}:${expires}`).digest('base64url').slice(0, 32);
}

export function publicUrl(key, now = Date.now()) {
  // Between 12 and 24 hours from now, depending on where in the window we are.
  const expires = (Math.floor(now / 1000 / URL_WINDOW_S) + 2) * URL_WINDOW_S;
  return `${config.publicBaseUrl}/uploads/${key}?e=${expires}&s=${signature(key, expires)}`;
}

export function verifyUrl(key, expires, given, now = Date.now()) {
  if (!isValidKey(key) || !/^\d{9,12}$/.test(String(expires)) || typeof given !== 'string') return false;
  if (Number(expires) * 1000 < now) return false;
  const expected = Buffer.from(signature(key, expires));
  const actual = Buffer.from(given);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export async function save(key, buffer) {
  await fsp.writeFile(filePath(key), buffer);
}

export async function read(key) {
  return fsp.readFile(filePath(key));
}

export function readStream(key) {
  return fs.createReadStream(filePath(key));
}

export async function exists(key) {
  if (!isValidKey(key)) return false;
  try {
    await fsp.access(filePath(key));
    return true;
  } catch {
    return false;
  }
}

// Best effort: a file that is already gone is not an error.
export async function remove(key) {
  if (!isValidKey(key)) return;
  try {
    await fsp.unlink(filePath(key));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Could not delete stored file ${key}: ${err.message}`);
  }
}

export async function removeMany(keys) {
  await Promise.all(keys.filter(Boolean).map((key) => remove(key)));
}
