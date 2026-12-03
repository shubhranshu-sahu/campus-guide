/**
 * config.js — Central Frontend Configuration
 * ===========================================
 * Automatically uses localhost during local dev, and `PRODUCTION_API_URL`
 * when served from Vercel (`https://campus--guide.vercel.app`).
 */
const LOCAL_API_URL = 'http://localhost:8000';
const PRODUCTION_API_URL = 'https://campus-guide-i2fr.onrender.com';

const isLocalHost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

export const CONFIG = {
    API_BASE_URL: isLocalHost ? LOCAL_API_URL : PRODUCTION_API_URL,

    APP_NAME: 'Campus Guide',
    VERSION: '1.0.0'
};
