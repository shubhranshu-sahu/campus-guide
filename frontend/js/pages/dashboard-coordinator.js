/**
 * dashboard-coordinator.js — Faculty Coordinator Portal Controller
 * ================================================================
 * Powers `dashboard-coordinator.html` and `manage-students.html`.
 * Connects to:
 *   - GET   /coordinator/me
 *   - GET   /coordinator/students
 *   - PATCH /coordinator/students/{id}/approve
 *   - PATCH /coordinator/students/{id}/reject
 */
import {
    apiFetch,
    escapeHtml,
    formatDate,
    hideLoader,
    initPortalChrome,
    requireAuthRole,
    showLoader,
    showToast
} from '../utils.js';

let allStudentsList = [];
let activeStudentFilter = 'all';
let studentSearchQuery = '';

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireAuthRole('coordinator')) return;

    initPortalChrome();
    initComingSoonLinks();
    initRejectionModalListeners();
    initStudentFilterTabs();
    initStudentSearchInput();

    await loadInitialWorkspace();
});

function initComingSoonLinks() {
    document.querySelectorAll('[data-coming-soon]').forEach((el) => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            showToast(el.getAttribute('data-coming-soon'), 'success');
        });
    });
}

async function loadInitialWorkspace() {
    showLoader('Loading coordinator workspace...');
    try {
        await Promise.all([loadCoordinatorProfile(), fetchStudentsData()]);
    } finally {
        hideLoader();
    }
}

async function loadCoordinatorProfile() {
    try {
        const coord = await apiFetch('/coordinator/me');

        const nameEl = document.getElementById('sidebar-coord-name');
        const emailEl = document.getElementById('sidebar-coord-email');
        const avatarEl = document.getElementById('sidebar-user-avatar');
        const headingEl = document.getElementById('coord-heading');
        const badgeEl = document.getElementById('coordinator-role-badge');

        if (nameEl) nameEl.textContent = coord.full_name;
        if (emailEl) emailEl.textContent = coord.email;
        if (avatarEl) avatarEl.textContent = coord.full_name ? coord.full_name.charAt(0).toUpperCase() : 'F';
        if (headingEl) headingEl.textContent = `Welcome, ${coord.full_name}`;
        if (badgeEl) badgeEl.textContent = `COORDINATOR • COLLEGE #${coord.college_id}`;
    } catch (error) {
        console.error('Error loading coordinator profile:', error);
        showToast(error.message, 'error');
    }
}

async function fetchStudentsData() {
    try {
        allStudentsList = await apiFetch('/coordinator/students');
        updateStudentStatsAndTables();
    } catch (error) {
        console.error('Error fetching students data:', error);
        showToast(error.message, 'error');
    }
}

function updateStudentStatsAndTables() {
    const pendingList = allStudentsList.filter((s) => s.status === 'pending');
    const approvedList = allStudentsList.filter((s) => s.status === 'approved');
    const rejectedList = allStudentsList.filter((s) => s.status === 'rejected');

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(value);
    };

    setText('stat-total-students', allStudentsList.length);
    setText('stat-pending-students', pendingList.length);
    setText('stat-approved-students', approvedList.length);
    setText('stat-rejected-students', rejectedList.length);

    setText('count-all-students', allStudentsList.length);
    setText('count-pending-students', pendingList.length);
    setText('count-approved-students', approvedList.length);
    setText('count-rejected-students', rejectedList.length);

    renderPendingStudentsTable(pendingList);
    renderAllStudentsTable();
}

function renderPendingStudentsTable(pendingList) {
    const tbody = document.getElementById('pending-students-tbody');
    if (!tbody) return;

    if (!pendingList.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; color: var(--color-text-muted); padding: 2rem;">
                    <i class="ph-bold ph-check-circle" style="font-size: 1.5rem; color: var(--color-success); margin-bottom: 0.5rem; display: block;"></i>
                    No pending student admission requests.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = pendingList
        .map(
            (student) => `
            <tr>
                <td style="font-weight: 700;">${escapeHtml(student.full_name)}</td>
                <td>${escapeHtml(student.email)}</td>
                <td style="color: var(--color-text-muted);">${formatDate(student.created_at)}</td>
                <td><span class="status-pill status-pending"><i class="ph-bold ph-clock"></i> Pending</span></td>
                <td style="text-align: right;">
                    <div class="action-btn-group" style="justify-content: flex-end;">
                        <button type="button" class="btn-sm btn-approve approve-student-btn" data-id="${student.id}">
                            <i class="ph-bold ph-check"></i> Approve
                        </button>
                        <button type="button" class="btn-sm btn-reject open-reject-student-btn" data-id="${student.id}">
                            <i class="ph-bold ph-x"></i> Reject
                        </button>
                    </div>
                </td>
            </tr>
        `
        )
        .join('');

    attachStudentTableListeners(tbody);
}

function renderAllStudentsTable() {
    const tbody =
        document.getElementById('students-table-tbody') ||
        document.getElementById('all-students-summary-tbody');
    if (!tbody) return;

    let filtered = allStudentsList;

    if (activeStudentFilter !== 'all') {
        filtered = filtered.filter((s) => s.status === activeStudentFilter);
    }

    if (studentSearchQuery) {
        const q = studentSearchQuery.toLowerCase();
        filtered = filtered.filter(
            (s) =>
                s.full_name.toLowerCase().includes(q) ||
                s.email.toLowerCase().includes(q)
        );
    }

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; color: var(--color-text-muted); padding: 2.5rem;">
                    No student records found matching your filters.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered
        .map((student) => {
            let statusPill = '';
            let actionBtnHTML = '';

            if (student.status === 'pending') {
                statusPill = `<span class="status-pill status-pending"><i class="ph-bold ph-clock"></i> Pending</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-approve approve-student-btn" data-id="${student.id}">
                        <i class="ph-bold ph-check"></i> Approve
                    </button>
                    <button type="button" class="btn-sm btn-reject open-reject-student-btn" data-id="${student.id}">
                        <i class="ph-bold ph-x"></i> Reject
                    </button>
                `;
            } else if (student.status === 'approved') {
                statusPill = `<span class="status-pill status-approved"><i class="ph-bold ph-check-circle"></i> Approved</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-reject open-reject-student-btn" data-id="${student.id}">
                        <i class="ph-bold ph-user-minus"></i> Revoke
                    </button>
                `;
            } else {
                statusPill = `<span class="status-pill status-rejected"><i class="ph-bold ph-x-circle"></i> Rejected</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-approve approve-student-btn" data-id="${student.id}">
                        <i class="ph-bold ph-arrows-counter-clockwise"></i> Re-Approve
                    </button>
                `;
            }

            const notes = student.rejection_reason
                ? `<span style="font-size: 0.78rem; color: var(--color-error);">${escapeHtml(student.rejection_reason)}</span>`
                : `<span style="color: var(--color-text-muted);">-</span>`;

            return `
                <tr>
                    <td style="font-weight: 700;">${escapeHtml(student.full_name)}</td>
                    <td>${escapeHtml(student.email)}</td>
                    <td>${statusPill}</td>
                    <td style="color: var(--color-text-muted);">${formatDate(student.created_at)}</td>
                    <td>${notes}</td>
                    <td style="text-align: right;">
                        <div class="action-btn-group" style="justify-content: flex-end;">
                            ${actionBtnHTML}
                        </div>
                    </td>
                </tr>
            `;
        })
        .join('');

    attachStudentTableListeners(tbody);
}

function attachStudentTableListeners(container) {
    container.querySelectorAll('.approve-student-btn').forEach((btn) => {
        btn.addEventListener('click', () => approveStudent(btn.getAttribute('data-id')));
    });

    container.querySelectorAll('.open-reject-student-btn').forEach((btn) => {
        btn.addEventListener('click', () => openRejectModal(btn.getAttribute('data-id')));
    });
}

async function approveStudent(studentId) {
    showLoader('Approving student admission...');
    try {
        const updated = await apiFetch(`/coordinator/students/${studentId}/approve`, {
            method: 'PATCH'
        });
        showToast(`Admitted ${updated.full_name}`, 'success');
        await fetchStudentsData();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}

async function rejectStudent(studentId, rejectionReason) {
    showLoader('Updating student admission...');
    try {
        const updated = await apiFetch(`/coordinator/students/${studentId}/reject`, {
            method: 'PATCH',
            body: { rejection_reason: rejectionReason || null }
        });
        showToast(`Rejected admission for ${updated.full_name}`, 'success');
        await fetchStudentsData();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}

function openRejectModal(studentId) {
    const modalEl = document.getElementById('reject-modal');
    const inputId = document.getElementById('reject-student-id');
    const inputReason = document.getElementById('reject-reason-input');

    if (modalEl && inputId) {
        inputId.value = studentId;
        if (inputReason) inputReason.value = '';
        if (typeof bootstrap !== 'undefined') {
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
    }
}

function closeRejectModal() {
    const modalEl = document.getElementById('reject-modal');
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    }
}

function initRejectionModalListeners() {
    const confirmBtn = document.getElementById('confirm-reject-btn');
    if (!confirmBtn) return;

    confirmBtn.addEventListener('click', async () => {
        const id = document.getElementById('reject-student-id').value;
        const reason = document.getElementById('reject-reason-input').value.trim();

        if (id) {
            closeRejectModal();
            await rejectStudent(id, reason);
        }
    });
}

function initStudentFilterTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            tabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            activeStudentFilter = tab.getAttribute('data-status');
            renderAllStudentsTable();
        });
    });
}

function initStudentSearchInput() {
    const searchInput = document.getElementById('student-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            studentSearchQuery = e.target.value.trim();
            renderAllStudentsTable();
        });
    }
}
