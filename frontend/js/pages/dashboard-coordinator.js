/**
 * dashboard-coordinator.js — Faculty Coordinator & Data Entries Controller
 * =========================================================================
 * Powers:
 *   - `dashboard-coordinator.html`
 *   - `manage-students.html`
 *   - `data-entries.html`
 *
 * Enforces author accountability in the UI:
 *   - Every entry clearly shows its author (`author_name`, or "You" badge).
 *   - Edit & Delete controls are ONLY rendered when `entry.created_by === currentCoordinatorId`
 *     (and strictly enforced on the backend with HTTP 403).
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

let currentCoordinator = null;
let allStudentsList = [];
let allEntriesList = [];

let activeStudentFilter = 'all';
let studentSearchQuery = '';

let activeCategoryFilter = 'all';
let mineOnlyFilter = false;
let entrySearchQuery = '';

document.addEventListener('DOMContentLoaded', async () => {
    if (!requireAuthRole('coordinator')) return;

    initPortalChrome();
    initRejectionModalListeners();
    initEntryModalListeners();
    initStudentFilterTabs();
    initStudentSearchInput();
    initCategoryFilterTabs();
    initMineOnlyToggle();
    initEntrySearchInput();

    await loadInitialWorkspace();
});

async function loadInitialWorkspace() {
    showLoader('Loading coordinator workspace...');
    try {
        // Load profile first so `currentCoordinator.id` is available when rendering author controls
        await loadCoordinatorProfile();
        await Promise.all([fetchStudentsData(), fetchEntriesData()]);
    } finally {
        hideLoader();
    }
}

async function loadCoordinatorProfile() {
    try {
        const coord = await apiFetch('/coordinator/me', { redirectOnForbidden: true });
        currentCoordinator = coord;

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

// =============================================================================
// STUDENT ADMISSION MANAGEMENT
// =============================================================================

async function fetchStudentsData() {
    try {
        allStudentsList = await apiFetch('/coordinator/students', { redirectOnForbidden: true });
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

// =============================================================================
// DATA ENTRIES (CRUD, AUTHOR OWNERSHIP & BOOTSTRAP MODALS)
// =============================================================================

async function fetchEntriesData() {
    try {
        allEntriesList = await apiFetch('/entries');
        const entriesStat = document.getElementById('stat-total-entries');
        if (entriesStat) entriesStat.textContent = String(allEntriesList.length);

        renderRecentEntriesTable();
        renderAllEntriesTable();
    } catch (error) {
        console.error('Error fetching data entries:', error);
        showToast(error.message, 'error');
    }
}

function isAuthor(entry) {
    if (!currentCoordinator) return false;
    return Number(entry.created_by) === Number(currentCoordinator.id);
}

function renderAuthorCell(entry) {
    const authorLabel = entry.author_name ? escapeHtml(entry.author_name) : 'Former Faculty';
    if (isAuthor(entry)) {
        return `<span style="font-weight: 600;">${authorLabel}</span> <span class="badge badge-purple" style="margin-left: 4px; padding: 1px 6px;">You</span>`;
    }
    return `<span style="color: var(--color-text-secondary);">${authorLabel}</span>`;
}

function renderRecentEntriesTable() {
    const tbody = document.getElementById('recent-entries-tbody');
    if (!tbody) return;

    if (!allEntriesList.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; color: var(--color-text-muted); padding: 2rem;">
                    No knowledge base entries posted yet.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = allEntriesList
        .slice(0, 5)
        .map((entry) => {
            const vectorizedBadge = entry.is_vectorized
                ? `<span class="badge badge-accent"><i class="ph-bold ph-sparkle"></i> Vectorized</span>`
                : `<span class="badge badge-purple"><i class="ph-bold ph-clock"></i> Pending RAG</span>`;

            return `
                <tr>
                    <td style="font-weight: 700;">${escapeHtml(entry.title)}</td>
                    <td><span style="text-transform: uppercase; font-size: 0.75rem; font-weight: 700; color: var(--color-primary);">${escapeHtml(entry.category)}</span></td>
                    <td>${renderAuthorCell(entry)}</td>
                    <td>${vectorizedBadge}</td>
                    <td style="color: var(--color-text-muted);">${formatDate(entry.created_at)}</td>
                    <td style="text-align: right;">
                        <button type="button" class="btn-sm btn-ghost view-entry-btn" data-id="${entry.id}">
                            <i class="ph-bold ph-eye"></i> View
                        </button>
                    </td>
                </tr>
            `;
        })
        .join('');

    attachEntryTableListeners(tbody);
}

function renderAllEntriesTable() {
    const tbody = document.getElementById('entries-table-tbody');
    if (!tbody) return;

    let filtered = allEntriesList;

    if (activeCategoryFilter !== 'all') {
        filtered = filtered.filter((e) => e.category === activeCategoryFilter);
    }

    if (mineOnlyFilter && currentCoordinator) {
        filtered = filtered.filter((e) => isAuthor(e));
    }

    if (entrySearchQuery) {
        const q = entrySearchQuery.toLowerCase();
        filtered = filtered.filter(
            (e) =>
                e.title.toLowerCase().includes(q) ||
                e.content.toLowerCase().includes(q) ||
                (e.author_name && e.author_name.toLowerCase().includes(q)) ||
                (e.tags && e.tags.some((t) => t.toLowerCase().includes(q)))
        );
    }

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; color: var(--color-text-muted); padding: 2.5rem;">
                    No knowledge entries found matching your filter.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered
        .map((entry) => {
            const vectorizedBadge = entry.is_vectorized
                ? `<span class="badge badge-accent" title="Indexed in Qdrant"><i class="ph-bold ph-sparkle"></i> Vectorized</span>`
                : `<span class="badge badge-purple" title="Queued for Part 2 AI embedding"><i class="ph-bold ph-clock"></i> Pending RAG</span>`;

            const tagChips =
                entry.tags && entry.tags.length > 0
                    ? entry.tags
                          .slice(0, 3)
                          .map(
                              (t) =>
                                  `<span style="font-size: 0.72rem; background: #1a1a1a; border: 1px solid var(--color-border); padding: 2px 6px; margin-right: 4px; display: inline-block; margin-bottom: 2px;">#${escapeHtml(t)}</span>`
                          )
                          .join('')
                    : `<span style="color: var(--color-text-muted);">-</span>`;

            const isExpired = entry.expiry_date && new Date(entry.expiry_date) < new Date();
            const metaLine = [
                entry.attachment_url
                    ? `<a href="${escapeHtml(entry.attachment_url)}" target="_blank" rel="noopener noreferrer" style="font-size: 0.75rem; color: var(--color-primary);"><i class="ph-bold ph-paperclip"></i> Attachment</a>`
                    : '',
                isExpired
                    ? `<span style="font-size: 0.72rem; color: var(--color-error);"><i class="ph-bold ph-warning"></i> Expired</span>`
                    : ''
            ]
                .filter(Boolean)
                .join(' &bull; ');

            const ownerActions = isAuthor(entry)
                ? `
                    <button type="button" class="btn-sm btn-approve edit-entry-btn" data-id="${entry.id}">
                        <i class="ph-bold ph-pencil-simple"></i> Edit
                    </button>
                    <button type="button" class="btn-sm btn-reject open-delete-entry-btn" data-id="${entry.id}">
                        <i class="ph-bold ph-trash"></i>
                    </button>
                `
                : `<span class="badge" title="Only the original author can edit or delete this entry" style="font-size: 0.68rem;"><i class="ph-bold ph-lock"></i> Author Only</span>`;

            return `
                <tr>
                    <td style="font-weight: 700; max-width: 260px;">
                        <div>${escapeHtml(entry.title)}</div>
                        ${metaLine ? `<div style="margin-top: 4px;">${metaLine}</div>` : ''}
                    </td>
                    <td><span style="text-transform: uppercase; font-size: 0.75rem; font-weight: 700; color: var(--color-primary);">${escapeHtml(entry.category)}</span></td>
                    <td>${renderAuthorCell(entry)}</td>
                    <td>${tagChips}</td>
                    <td>${vectorizedBadge}</td>
                    <td style="color: var(--color-text-muted);">${formatDate(entry.created_at)}</td>
                    <td style="text-align: right;">
                        <div class="action-btn-group" style="justify-content: flex-end; align-items: center;">
                            <button type="button" class="btn-sm btn-ghost view-entry-btn" data-id="${entry.id}">
                                <i class="ph-bold ph-eye"></i> View
                            </button>
                            ${ownerActions}
                        </div>
                    </td>
                </tr>
            `;
        })
        .join('');

    attachEntryTableListeners(tbody);
}

function attachEntryTableListeners(container) {
    container.querySelectorAll('.view-entry-btn').forEach((btn) => {
        btn.addEventListener('click', () => openViewEntryModal(btn.getAttribute('data-id')));
    });

    container.querySelectorAll('.edit-entry-btn').forEach((btn) => {
        btn.addEventListener('click', () => openEditEntryModal(btn.getAttribute('data-id')));
    });

    container.querySelectorAll('.open-delete-entry-btn').forEach((btn) => {
        btn.addEventListener('click', () => openDeleteEntryModal(btn.getAttribute('data-id')));
    });
}

function initEntryModalListeners() {
    const openCreateBtn = document.getElementById('open-create-modal-btn');
    const form = document.getElementById('data-entry-form');
    const confirmDeleteBtn = document.getElementById('confirm-delete-entry-btn');

    if (openCreateBtn) openCreateBtn.addEventListener('click', openCreateEntryModal);

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            await saveEntry();
        });
    }

    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', async () => {
            const id = document.getElementById('delete-entry-id').value;
            if (id) {
                closeModalById('delete-entry-modal');
                await deleteEntry(id);
            }
        });
    }
}

function showModalById(modalId) {
    const modalEl = document.getElementById(modalId);
    if (modalEl && typeof bootstrap !== 'undefined') {
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }
}

function closeModalById(modalId) {
    const modalEl = document.getElementById(modalId);
    if (modalEl && typeof bootstrap !== 'undefined') {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    }
}

function openCreateEntryModal() {
    const form = document.getElementById('data-entry-form');
    const viewContainer = document.getElementById('modal-view-container');
    const titleEl = document.getElementById('modal-entry-title');
    const submitBtnSpan = document.querySelector('#save-entry-submit-btn span');

    if (!form || !viewContainer) return;

    document.getElementById('entry-mode').value = 'add';
    document.getElementById('entry-id-input').value = '';
    document.getElementById('entry-title-input').value = '';
    document.getElementById('entry-category-select').value = 'general';
    document.getElementById('entry-tags-input').value = '';
    document.getElementById('entry-expiry-input').value = '';
    document.getElementById('entry-url-input').value = '';
    document.getElementById('entry-content-input').value = '';

    titleEl.textContent = 'Add New Data Entry';
    if (submitBtnSpan) submitBtnSpan.textContent = 'Save & Publish';

    viewContainer.style.display = 'none';
    form.style.display = 'block';
    showModalById('entry-modal');
}

function openEditEntryModal(entryId) {
    const entry = allEntriesList.find((e) => String(e.id) === String(entryId));
    if (!entry) return;

    if (!isAuthor(entry)) {
        showToast('Only the original author can edit this entry.', 'error');
        return;
    }

    const form = document.getElementById('data-entry-form');
    const viewContainer = document.getElementById('modal-view-container');
    const titleEl = document.getElementById('modal-entry-title');
    const submitBtnSpan = document.querySelector('#save-entry-submit-btn span');

    document.getElementById('entry-mode').value = 'edit';
    document.getElementById('entry-id-input').value = entry.id;
    document.getElementById('entry-title-input').value = entry.title;
    document.getElementById('entry-category-select').value = entry.category || 'general';
    document.getElementById('entry-tags-input').value = entry.tags ? entry.tags.join(', ') : '';
    document.getElementById('entry-url-input').value = entry.attachment_url || '';
    document.getElementById('entry-content-input').value = entry.content;
    document.getElementById('entry-expiry-input').value = entry.expiry_date
        ? entry.expiry_date.split('T')[0]
        : '';

    titleEl.textContent = 'Edit Data Entry';
    if (submitBtnSpan) submitBtnSpan.textContent = 'Update Entry';

    viewContainer.style.display = 'none';
    form.style.display = 'block';
    showModalById('entry-modal');
}

function openViewEntryModal(entryId) {
    const entry = allEntriesList.find((e) => String(e.id) === String(entryId));
    if (!entry) return;

    const form = document.getElementById('data-entry-form');
    const viewContainer = document.getElementById('modal-view-container');
    const titleEl = document.getElementById('modal-entry-title');

    titleEl.textContent = entry.title;

    const categoryBadge = `<span class="badge badge-purple" style="text-transform: uppercase;">${escapeHtml(entry.category)}</span>`;
    const authorLabel = entry.author_name ? escapeHtml(entry.author_name) : 'Former Faculty';
    const authorBadge = `<span class="badge"><i class="ph-bold ph-user-circle"></i> Author: ${authorLabel}</span>`;
    const vectorBadge = entry.is_vectorized
        ? `<span class="badge badge-accent"><i class="ph-bold ph-sparkle"></i> Vectorized</span>`
        : `<span class="badge badge-purple"><i class="ph-bold ph-clock"></i> Pending RAG Indexing</span>`;

    const tagChips =
        entry.tags && entry.tags.length > 0
            ? entry.tags
                  .map(
                      (t) =>
                          `<span style="font-size: 0.75rem; background: #1a1a1a; border: 1px solid var(--color-border); padding: 2px 8px;">#${escapeHtml(t)}</span>`
                  )
                  .join(' ')
            : '';

    document.getElementById('view-badges').innerHTML = `${categoryBadge} ${authorBadge} ${vectorBadge} ${tagChips}`;
    document.getElementById('view-content-text').textContent = entry.content;

    const attachEl = document.getElementById('view-attachment-link');
    attachEl.innerHTML = entry.attachment_url
        ? `<a href="${escapeHtml(entry.attachment_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm"><i class="ph-bold ph-paperclip"></i> Open Attachment</a>`
        : '';

    const expiryNote = entry.expiry_date ? ` &bull; Expires: ${formatDate(entry.expiry_date)}` : '';
    document.getElementById('view-dates').textContent = `Posted: ${formatDate(entry.created_at)}${expiryNote}`;

    if (form) form.style.display = 'none';
    if (viewContainer) viewContainer.style.display = 'block';
    showModalById('entry-modal');
}

function openDeleteEntryModal(entryId) {
    const entry = allEntriesList.find((e) => String(e.id) === String(entryId));
    if (!entry) return;

    if (!isAuthor(entry)) {
        showToast('Only the original author can delete this entry.', 'error');
        return;
    }

    document.getElementById('delete-entry-id').value = entry.id;
    document.getElementById('delete-entry-name').textContent = entry.title;
    showModalById('delete-entry-modal');
}

async function saveEntry() {
    const mode = document.getElementById('entry-mode').value;
    const entryId = document.getElementById('entry-id-input').value;

    const title = document.getElementById('entry-title-input').value.trim();
    const category = document.getElementById('entry-category-select').value;
    const tagsRaw = document.getElementById('entry-tags-input').value.trim();
    const expiryRaw = document.getElementById('entry-expiry-input').value;
    const urlRaw = document.getElementById('entry-url-input').value.trim();
    const content = document.getElementById('entry-content-input').value.trim();

    const tags = tagsRaw ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean) : [];
    const expiry_date = expiryRaw ? `${expiryRaw}T23:59:59` : null;
    const attachment_url = urlRaw || null;

    const submitBtn = document.getElementById('save-entry-submit-btn');
    submitBtn.disabled = true;
    showLoader(mode === 'add' ? 'Publishing entry...' : 'Updating entry...');

    try {
        const path = mode === 'add' ? '/entries' : `/entries/${entryId}`;
        const method = mode === 'add' ? 'POST' : 'PATCH';

        await apiFetch(path, {
            method,
            redirectOnForbidden: false,
            body: { title, content, category, tags, expiry_date, attachment_url }
        });

        showToast(mode === 'add' ? 'Entry published successfully!' : 'Entry updated successfully!', 'success');
        closeModalById('entry-modal');
        await fetchEntriesData();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        submitBtn.disabled = false;
        hideLoader();
    }
}

async function deleteEntry(entryId) {
    showLoader('Deleting entry...');
    try {
        await apiFetch(`/entries/${entryId}`, {
            method: 'DELETE',
            redirectOnForbidden: false
        });
        showToast('Entry deleted successfully.', 'success');
        await fetchEntriesData();
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        hideLoader();
    }
}

// =============================================================================
// FILTER & SEARCH HANDLERS
// =============================================================================

function initStudentFilterTabs() {
    const tabs = document.querySelectorAll('.tab-btn[data-status]');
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

function initCategoryFilterTabs() {
    const tabs = document.querySelectorAll('.tab-btn[data-category]');
    tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            tabs.forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            activeCategoryFilter = tab.getAttribute('data-category');
            renderAllEntriesTable();
        });
    });
}

function initMineOnlyToggle() {
    const toggleBtn = document.getElementById('mine-only-toggle');
    if (!toggleBtn) return;

    toggleBtn.addEventListener('click', () => {
        mineOnlyFilter = !mineOnlyFilter;
        toggleBtn.classList.toggle('active', mineOnlyFilter);
        toggleBtn.setAttribute('aria-pressed', String(mineOnlyFilter));
        renderAllEntriesTable();
    });
}

function initEntrySearchInput() {
    const searchInput = document.getElementById('entry-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            entrySearchQuery = e.target.value.trim();
            renderAllEntriesTable();
        });
    }
}
