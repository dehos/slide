// Versi dibaca dari "version" di package.json (disuntik saat build lewat vite.config.js).
// Ditampilkan sebagai "v<mayor>.<minor>", misalnya package.json 1.1.0 tampil "v1.1".
// ATURAN: setiap ada perubahan yang di-push, naikkan minor di package.json (1.0.0 -> 1.1.0).
/* global __APP_VERSION__ */
const raw = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
export const APP_VERSION = `v${raw.split('.').slice(0, 2).join('.')}`
