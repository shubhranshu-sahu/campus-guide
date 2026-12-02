/**
 * auth.js — Login & Registration Controller
 * ==========================================
 * Connects `login.html` and `register.html` to FastAPI endpoints using
 * the centralized `apiFetch`, `showLoader`, `hideLoader`, and `showToast`
 * utilities (with API base URL configured in `../config.js`).
 */
import { apiFetch, hideLoader, showLoader, showToast } from '../utils.js';

document.addEventListener('DOMContentLoaded', () => {
    initAuthAnimations();
    initPasswordToggle();
    initRoleSelectionFlow();
    loadCollegeCodes();
    initLoginForm();
    initRegisterForm();
});

function initAuthAnimations() {
    if (typeof gsap === 'undefined') return;
    gsap.from('#auth-card', {
        opacity: 0,
        y: 25,
        scale: 0.98,
        duration: 0.6,
        ease: 'power3.out'
    });
}

function initPasswordToggle() {
    const toggleBtn = document.getElementById('toggle-password');
    const passwordInput = document.getElementById('login-password') || document.getElementById('reg-password');
    const toggleIcon = document.getElementById('toggle-password-icon');

    if (toggleBtn && passwordInput && toggleIcon) {
        toggleBtn.addEventListener('click', () => {
            const isPassword = passwordInput.getAttribute('type') === 'password';
            passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
            toggleIcon.className = isPassword ? 'ph-bold ph-eye-slash' : 'ph-bold ph-eye';
        });
    }
}

function initRoleSelectionFlow() {
    const roleCards = document.querySelectorAll('.role-card');
    const selectionView = document.getElementById('role-selection-view');
    const formView = document.getElementById('registration-form-view') || document.getElementById('login-form-view');
    const backBtn = document.getElementById('back-to-roles-btn');

    const isRegister = !!document.getElementById('register-role');
    const roleInput = isRegister ? document.getElementById('register-role') : document.getElementById('login-role');
    const formTitle = document.getElementById('form-role-title');
    const formSubtitle = document.getElementById('form-role-subtitle');
    const submitBtnSpan = document.querySelector(isRegister ? '#register-submit-btn span' : '#login-submit-btn span');

    const fieldsPerson = document.getElementById('fields-person');
    const fieldsCollege = document.getElementById('fields-college');
    const fName = document.getElementById('reg-person-first-name');
    const lName = document.getElementById('reg-person-last-name');
    const pColCode = document.getElementById('reg-person-college-code');
    const cName = document.getElementById('reg-college-name');
    const cCode = document.getElementById('reg-college-code-input');
    const cLoc = document.getElementById('reg-college-location');

    if (!roleCards.length || !selectionView || !formView) return;

    roleCards.forEach((card) => {
        card.addEventListener('click', () => {
            const role = card.getAttribute('data-role');
            if (roleInput) roleInput.value = role;

            if (isRegister) {
                if (role === 'student') {
                    formTitle.textContent = 'Create Student Account';
                    submitBtnSpan.textContent = 'Join as Student';
                } else if (role === 'coordinator') {
                    formTitle.textContent = 'Create Faculty Account';
                    submitBtnSpan.textContent = 'Join as Faculty';
                } else if (role === 'college') {
                    formTitle.textContent = 'Register Institution';
                    submitBtnSpan.textContent = 'Register College';
                }

                const isPerson = role === 'student' || role === 'coordinator';
                if (fieldsPerson) fieldsPerson.style.display = isPerson ? 'block' : 'none';
                if (fieldsCollege) fieldsCollege.style.display = !isPerson ? 'block' : 'none';

                if (fName) fName.required = isPerson;
                if (lName) lName.required = isPerson;
                if (pColCode) pColCode.required = isPerson;
                if (cName) cName.required = !isPerson;
                if (cCode) cCode.required = !isPerson;
                if (cLoc) cLoc.required = !isPerson;
            } else {
                if (role === 'student') {
                    formTitle.textContent = 'Student Portal Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in with your approved student credentials';
                    submitBtnSpan.textContent = 'Sign In as Student';
                } else if (role === 'coordinator') {
                    formTitle.textContent = 'Faculty Coordinator Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in to manage student approvals & campus data';
                    submitBtnSpan.textContent = 'Sign In as Faculty';
                } else if (role === 'college') {
                    formTitle.textContent = 'College Admin Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in to manage your college hub';
                    submitBtnSpan.textContent = 'Sign In as Admin';
                }
            }

            selectionView.style.display = 'none';
            formView.style.display = 'block';

            if (typeof gsap !== 'undefined') {
                gsap.from(formView, { opacity: 0, y: 15, duration: 0.3, ease: 'power2.out' });
            }
        });
    });

    if (backBtn) {
        backBtn.addEventListener('click', () => {
            formView.style.display = 'none';
            selectionView.style.display = 'block';

            if (typeof gsap !== 'undefined') {
                gsap.from(selectionView, { opacity: 0, y: -15, duration: 0.3, ease: 'power2.out' });
            }
        });
    }
}

async function loadCollegeCodes() {
    const select = document.getElementById('reg-person-college-code');
    if (!select) return;

    try {
        const colleges = await apiFetch('/college/public/codes', { auth: false });

        if (!colleges || colleges.length === 0) {
            select.innerHTML = `<option value="" disabled selected>No active colleges found (Register a College first)</option>`;
            return;
        }

        select.innerHTML = `
            <option value="" disabled selected>Choose your institution...</option>
            ${colleges.map((col) => `<option value="${col.code}">${col.name} (Code: ${col.code})</option>`).join('')}
        `;
    } catch (error) {
        console.error('Error loading college codes:', error);
        select.innerHTML = `<option value="" disabled selected>Unable to load colleges. Ensure API is running.</option>`;
    }
}

function initLoginForm() {
    const form = document.getElementById('login-form');
    const submitBtn = document.getElementById('login-submit-btn');
    if (!form || !submitBtn) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const role = document.getElementById('login-role').value;
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;

        if (!role) {
            showToast('Please select your role first.', 'error');
            return;
        }

        const originalHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Authenticating...</span> <i class="ph-bold ph-spinner ph-spin"></i>`;
        showLoader('Verifying credentials...');

        try {
            const data = await apiFetch(`/auth/${role}/login`, {
                method: 'POST',
                auth: false,
                body: { email, password }
            });

            localStorage.setItem('auth_token', data.access_token);
            localStorage.setItem('token_type', data.token_type);
            localStorage.setItem('user_role', data.entity_type);
            localStorage.setItem('user_id', String(data.entity_id));
            localStorage.setItem('college_id', String(data.college_id));

            showLoader('Loading your portal...');
            try {
                const meData = await apiFetch('/auth/me', { redirectOnAuthError: false });
                localStorage.setItem('user_profile', JSON.stringify(meData));
            } catch (err) {
                console.warn('Could not pre-fetch profile:', err);
            }

            showToast('Login successful! Redirecting...', 'success');

            const targetPage =
                data.entity_type === 'college'
                    ? 'dashboard-admin.html'
                    : data.entity_type === 'coordinator'
                        ? 'dashboard-coordinator.html'
                        : 'dashboard-student.html';

            setTimeout(() => {
                window.location.href = targetPage;
            }, 700);
        } catch (error) {
            hideLoader();
            showToast(error.message, 'error');
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHtml;
        }
    });
}

function initRegisterForm() {
    const form = document.getElementById('register-form');
    const submitBtn = document.getElementById('register-submit-btn');
    if (!form || !submitBtn) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const role = document.getElementById('register-role').value;
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const originalHtml = submitBtn.innerHTML;

        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Submitting...</span> <i class="ph-bold ph-spinner ph-spin"></i>`;

        let endpoint = '';
        let payload = {};

        try {
            if (role === 'student' || role === 'coordinator') {
                const firstName = document.getElementById('reg-person-first-name').value.trim();
                const lastName = document.getElementById('reg-person-last-name').value.trim();
                const fullName = `${firstName} ${lastName}`.trim();
                const collegeCode = document.getElementById('reg-person-college-code').value;

                if (!collegeCode) {
                    throw new Error('Please select a valid College Code from the dropdown.');
                }

                endpoint = `/auth/${role}/register`;
                payload = {
                    full_name: fullName,
                    email,
                    password,
                    college_code: collegeCode
                };
            } else if (role === 'college') {
                const name = document.getElementById('reg-college-name').value.trim();
                const code = document.getElementById('reg-college-code-input').value.trim().toUpperCase();
                const location = document.getElementById('reg-college-location').value.trim();
                const description = document.getElementById('reg-college-desc').value.trim() || null;

                if (!name || !code || !location) {
                    throw new Error('Please fill in College Name, College Code, and Location.');
                }

                endpoint = '/auth/college/register';
                payload = { name, code, email, password, location, description };
            } else {
                throw new Error('Please select a role first.');
            }

            showLoader('Creating your account...');
            await apiFetch(endpoint, {
                method: 'POST',
                auth: false,
                body: payload
            });

            const successMsg =
                role === 'college'
                    ? 'College registered! Redirecting to login...'
                    : 'Request submitted! Wait for approval, then sign in.';

            showToast(successMsg, 'success');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 1400);
        } catch (error) {
            hideLoader();
            showToast(error.message, 'error');
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHtml;
        }
    });
}
