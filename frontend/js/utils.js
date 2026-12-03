/**
 * utils.js — Shared Frontend Utilities & API Client
 * ==================================================
 * Centralizes:
 *   - Full-screen loading overlay (`showLoader` / `hideLoader`)
 *   - Toast notifications (`showToast`)
 *   - Safe HTML escaping (`escapeHtml`) & date formatting (`formatDate`)
 *   - Authenticated `apiFetch()` using `CONFIG.API_BASE_URL` from config.js
 */
import { CONFIG } from './config.js';

export function showLoader(label = 'Please wait...') {
    const loader = document.getElementById('action-loader');
    const labelEl = document.getElementById('loader-label');
    if (!loader) return;
    if (labelEl) labelEl.textContent = label;
    loader.classList.add('active');
}

export function hideLoader() {
    const loader = document.getElementById('action-loader');
    if (loader) loader.classList.remove('active');
}

export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icon = type === 'success' ? 'ph-check-circle' : 'ph-warning-circle';
    toast.innerHTML = `<i class="ph-bold ${icon}" style="font-size: 1.2rem; flex-shrink: 0;"></i> <span>${escapeHtml(message)}</span>`;

    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

export function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[ch]);
}

export function formatDate(isoString) {
    if (!isoString) return '-';
    return new Date(isoString).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

/**
 * Checks stored auth session & role before rendering protected portal pages.
 */
export function requireAuthRole(expectedRole) {
    const token = localStorage.getItem('auth_token');
    const role = localStorage.getItem('user_role');

    if (!token || role !== expectedRole) {
        window.location.href = 'login.html';
        return false;
    }
    return true;
}

/**
 * Shared mobile sidebar drawer + backdrop + logout wiring for all portal pages.
 */
export function initPortalChrome() {
    const toggleBtn = document.getElementById('mobile-toggle-btn');
    const closeSidebarBtn = document.getElementById('mobile-sidebar-close');
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');

    const closeDrawer = () => {
        if (sidebar) sidebar.classList.remove('active');
        if (backdrop) backdrop.classList.remove('active');
    };

    if (toggleBtn && sidebar) {
        toggleBtn.addEventListener('click', () => {
            const isOpen = sidebar.classList.toggle('active');
            if (backdrop) backdrop.classList.toggle('active', isOpen);
        });
    }

    if (closeSidebarBtn) closeSidebarBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.clear();
            showToast('Logged out successfully.', 'success');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 600);
        });
    }
}

/**
 * Wrapper around fetch() that prepends `CONFIG.API_BASE_URL`, attaches JWT when
 * `auth: true`, parses JSON errors cleanly, and handles 401/403 session loss.
 */
export async function apiFetch(
    path,
    { method = 'GET', body = null, auth = true, redirectOnAuthError = true, redirectOnForbidden = false } = {}
) {
    const headers = {};
    if (body !== null) {
        headers['Content-Type'] = 'application/json';
    }
    if (auth) {
        const token = localStorage.getItem('auth_token');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
    }

    const response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : null
    });

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        const shouldLogout =
            auth &&
            redirectOnAuthError &&
            (response.status === 401 || (redirectOnForbidden && response.status === 403));

        if (shouldLogout) {
            localStorage.clear();
            showToast((data && data.detail) || 'Session expired. Please sign in again.', 'error');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 1000);
        }
        throw new Error((data && data.detail) || `Request failed (${response.status})`);
    }

    return data;
}
