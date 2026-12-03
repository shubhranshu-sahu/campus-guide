/**
 * dashboard-admin.js — College Admin Portal Controller
 * ====================================================
 * Powers `dashboard-admin.html` and `manage-coordinators.html`.
 * Connects to:
 *   - GET   /college/me
 *   - GET   /college/coordinators
 *   - PATCH /college/coordinators/{id}/approve
 *   - PATCH /college/coordinators/{id}/reject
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

let allCoordinatorsList = [];
let activeStatusFilter = 'all';
let currentSearchQuery = '';

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireAuthRole('college')) return;

    initPortalChrome();
    initComingSoonLinks();
    initModalListeners();
    initFilterTabs();
    initSearchInput();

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
    showLoader('Loading college workspace...');
    try {
        await Promise.all([loadCollegeProfile(), fetchCoordinators(), fetchCampusEntries()]);
    } finally {
        hideLoader();
    }
}

async function loadCollegeProfile() {
    try {
        const college = await apiFetch('/college/me', { redirectOnForbidden: true });

        const nameEl = document.getElementById('sidebar-college-name');
        const locMetaEl = document.getElementById('sidebar-college-location');
        const codeBadge = document.getElementById('college-code-badge');
        const avatarEl = document.getElementById('sidebar-user-avatar');
        const headingEl = document.getElementById('college-heading');
        const locEl = document.getElementById('college-location-sub');

        if (nameEl) nameEl.textContent = college.name;
        if (locMetaEl) locMetaEl.textContent = college.location || 'College Admin';
        if (codeBadge) codeBadge.textContent = `CODE: ${college.code}`;
        if (avatarEl) avatarEl.textContent = college.name ? college.name.charAt(0).toUpperCase() : 'C';
        if (headingEl) headingEl.textContent = `${college.name} Admin`;
        if (locEl) locEl.textContent = `${college.location} • Institution Code: ${college.code}`;
    } catch (error) {
        console.error('Error loading college profile:', error);
        showToast(error.message, 'error');
    }
}

async function fetchCoordinators() {
    try {
        allCoordinatorsList = await apiFetch('/college/coordinators', { redirectOnForbidden: true });
        updateStatsAndTables();
    } catch (error) {
        console.error('Error loading coordinators:', error);
        showToast(error.message, 'error');
    }
}

async function fetchCampusEntries() {
    try {
        const entries = await apiFetch('/entries');
        const entriesStat = document.getElementById('stat-total-entries');
        if (entriesStat) entriesStat.textContent = String(entries.length);

        const tbody = document.getElementById('admin-entries-tbody');
        if (!tbody) return;

        if (!entries.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--color-text-muted); padding: 2rem;">
                        No campus knowledge entries have been published by your coordinators yet.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = entries
            .slice(0, 8)
            .map((entry) => {
                const author = entry.author_name ? escapeHtml(entry.author_name) : 'Former Faculty';
                const vectorBadge = entry.is_vectorized
                    ? `<span class="badge badge-accent"><i class="ph-bold ph-sparkle"></i> Vectorized</span>`
                    : `<span class="badge badge-purple"><i class="ph-bold ph-clock"></i> Pending RAG</span>`;

                return `
                    <tr>
                        <td style="font-weight: 700;">${escapeHtml(entry.title)}</td>
                        <td><span style="text-transform: uppercase; font-size: 0.75rem; font-weight: 700; color: var(--color-primary);">${escapeHtml(entry.category)}</span></td>
                        <td>${author}</td>
                        <td>${vectorBadge}</td>
                        <td style="color: var(--color-text-muted);">${formatDate(entry.created_at)}</td>
                    </tr>
                `;
            })
            .join('');
    } catch (error) {
        console.error('Error loading campus entries:', error);
    }
}

function updateStatsAndTables() {
    const pendingList = allCoordinatorsList.filter((c) => c.status === 'pending');
    const approvedList = allCoordinatorsList.filter((c) => c.status === 'approved');
    const rejectedList = allCoordinatorsList.filter((c) => c.status === 'rejected');

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(value);
    };

    setText('stat-total-coordinators', allCoordinatorsList.length);
    setText('stat-pending-coordinators', pendingList.length);
    setText('stat-approved-coordinators', approvedList.length);
    setText('stat-rejected-coordinators', rejectedList.length);

    setText('count-all', allCoordinatorsList.length);
    setText('count-pending', pendingList.length);
    setText('count-approved', approvedList.length);
    setText('count-rejected', rejectedList.length);

    renderPendingTable(pendingList);
    renderAllCoordinatorsTable();
}

function renderPendingTable(pendingList) {
    const tbody = document.getElementById('pending-requests-tbody');
    if (!tbody) return;

    if (!pendingList.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; color: var(--color-text-muted); padding: 2rem;">
                    <i class="ph-bold ph-check-circle" style="font-size: 1.5rem; color: var(--color-success); margin-bottom: 0.5rem; display: block;"></i>
                    No pending coordinator requests at this time.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = pendingList
        .map(
            (coord) => `
            <tr>
                <td style="font-weight: 700;">${escapeHtml(coord.full_name)}</td>
                <td>${escapeHtml(coord.email)}</td>
                <td style="color: var(--color-text-muted);">${formatDate(coord.created_at)}</td>
                <td><span class="status-pill status-pending"><i class="ph-bold ph-clock"></i> Pending</span></td>
                <td style="text-align: right;">
                    <div class="action-btn-group" style="justify-content: flex-end;">
                        <button type="button" class="btn-sm btn-approve approve-btn" data-id="${coord.id}">
                            <i class="ph-bold ph-check"></i> Approve
                        </button>
                        <button type="button" class="btn-sm btn-reject open-reject-btn" data-id="${coord.id}">
                            <i class="ph-bold ph-x"></i> Reject
                        </button>
                    </div>
                </td>
            </tr>
        `
        )
        .join('');

    attachTableActionListeners(tbody);
}

function renderAllCoordinatorsTable() {
    const tbody =
        document.getElementById('coordinators-table-tbody') ||
        document.getElementById('all-coordinators-summary-tbody');
    if (!tbody) return;

    let filtered = allCoordinatorsList;

    if (activeStatusFilter !== 'all') {
        filtered = filtered.filter((c) => c.status === activeStatusFilter);
    }

    if (currentSearchQuery) {
        const q = currentSearchQuery.toLowerCase();
        filtered = filtered.filter(
            (c) =>
                c.full_name.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q)
        );
    }

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; color: var(--color-text-muted); padding: 2.5rem;">
                    No coordinator records found matching your filters.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered
        .map((coord) => {
            let statusPill = '';
            let actionBtnHTML = '';

            if (coord.status === 'pending') {
                statusPill = `<span class="status-pill status-pending"><i class="ph-bold ph-clock"></i> Pending</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-approve approve-btn" data-id="${coord.id}">
                        <i class="ph-bold ph-check"></i> Approve
                    </button>
                    <button type="button" class="btn-sm btn-reject open-reject-btn" data-id="${coord.id}">
                        <i class="ph-bold ph-x"></i> Reject
                    </button>
                `;
            } else if (coord.status === 'approved') {
                statusPill = `<span class="status-pill status-approved"><i class="ph-bold ph-check-circle"></i> Approved</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-reject open-reject-btn" data-id="${coord.id}">
                        <i class="ph-bold ph-user-minus"></i> Revoke Access
                    </button>
                `;
            } else {
                statusPill = `<span class="status-pill status-rejected"><i class="ph-bold ph-x-circle"></i> Rejected</span>`;
                actionBtnHTML = `
                    <button type="button" class="btn-sm btn-approve approve-btn" data-id="${coord.id}">
                        <i class="ph-bold ph-arrows-counter-clockwise"></i> Re-Approve
                    </button>
                `;
            }

            const notes = coord.rejection_reason
                ? `<span style="font-size: 0.78rem; color: var(--color-error);">${escapeHtml(coord.rejection_reason)}</span>`
                : `<span style="color: var(--color-text-muted);">-</span>`;

            return `
                <tr>
                    <td style="font-weight: 700;">${escapeHtml(coord.full_name)}</td>
                    <td>${escapeHtml(coord.email)}</td>
                    <td>${statusPill}</td>
                    <td style="color: var(--color-text-muted);">${formatDate(coord.created_at)}</td>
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

    attachTableActionListeners(tbody);
}

function attachTableActionListeners(container) {
    container.querySelectorAll('.approve-btn').forEach((btn) => {
        btn.addEventListener('click', () => approveCoordinator(btn.getAttribute('data-id')));
    });

    container.querySelectorAll('.open-reject-btn').forEach((btn) => {
        btn.addEventListener('click', () => openRejectModal(btn.getAttribute('data-id')));
    });
}

async function approveCoordinator(coordinatorId) {
    showLoader('Approving coordinator...');
    try {
        const updated = await apiFetch(`/college/coordinators/${coordinatorId}/approve`, {
            method: 'PATCH'
        });
        showToast(`Approved access for ${updated.full_name}`, 'success');
        await fetchCoordinators();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}

async function rejectCoordinator(coordinatorId, rejectionReason) {
    showLoader('Updating coordinator status...');
    try {
        const updated = await apiFetch(`/college/coordinators/${coordinatorId}/reject`, {
            method: 'PATCH',
            body: { rejection_reason: rejectionReason || null }
        });
        showToast(`Rejected access for ${updated.full_name}`, 'success');
        await fetchCoordinators();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}

function openRejectModal(coordinatorId) {
    const modalEl = document.getElementById('reject-modal');
    const inputId = document.getElementById('reject-coordinator-id');
    const inputReason = document.getElementById('reject-reason-input');

    if (modalEl && inputId) {
        inputId.value = coordinatorId;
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

function initModalListeners() {
    const confirmBtn = document.getElementById('confirm-reject-btn');
    if (!confirmBtn) return;

    confirmBtn.addEventListener('click', async () => {
        const id = document.getElementById('reject-coordinator-id').value;
        const reason = document.getElementById('reject-reason-input').value.trim();

        if (id) {
            closeRejectModal();
            await rejectCoordinator(id, reason);
        }
    });
}

function initFilterTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            tabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            activeStatusFilter = tab.getAttribute('data-status');
            renderAllCoordinatorsTable();
        });
    });
}

function initSearchInput() {
    const searchInput = document.getElementById('coordinator-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentSearchQuery = e.target.value.trim();
            renderAllCoordinatorsTable();
        });
    }
}
