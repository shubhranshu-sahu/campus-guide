/**
 * config.js — Central Frontend Configuration
 * ===========================================
 * Change `API_BASE_URL` in this ONE file when deploying your FastAPI backend.
 * Every JS page controller imports `CONFIG` from here (via `utils.js`).
 */
export const CONFIG = {
    // Local FastAPI backend URL (replace with your deployed URL in production, e.g. 'https://api.yourdomain.com')
    API_BASE_URL: 'http://localhost:8000',

    APP_NAME: 'Campus Guide',
    VERSION: '1.0.0'
};
