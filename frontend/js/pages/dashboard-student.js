/**
 * dashboard-student.js — Student Portal Controller
 * =================================================
 * Connects to `GET /auth/me` using `utils.js` to display the verified
 * student's session & admission details.
 */
import {
    apiFetch,
    formatDate,
    hideLoader,
    initPortalChrome,
    requireAuthRole,
    showLoader,
    showToast
} from '../utils.js';

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireAuthRole('student')) return;

    initPortalChrome();
    document.querySelectorAll('[data-coming-soon]').forEach((el) => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            showToast(el.getAttribute('data-coming-soon'), 'success');
        });
    });

    await loadStudentProfile();
});

async function loadStudentProfile() {
    showLoader('Loading student portal...');
    try {
        const data = await apiFetch('/auth/me');
        const profile = data.profile;

        const setText = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };

        setText('sidebar-student-name', profile.full_name);
        setText('sidebar-student-email', profile.email);
        setText('sidebar-user-avatar', profile.full_name ? profile.full_name.charAt(0).toUpperCase() : 'S');
        setText('student-college-badge', `COLLEGE #${profile.college_id}`);
        setText('student-heading', `Welcome, ${profile.full_name}`);
        setText('student-status-val', String(profile.status || 'approved').toUpperCase());
        setText('student-college-val', `College #${profile.college_id}`);

        const approvedEl = document.getElementById('student-approved-date');
        if (approvedEl) {
            approvedEl.innerHTML = `<i class="ph-bold ph-calendar-check"></i> Approved ${formatDate(profile.approved_at || profile.created_at)}`;
        }
    } catch (error) {
        console.error('Error loading student profile:', error);
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}
