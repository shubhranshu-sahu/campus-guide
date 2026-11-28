// auth.js - Authentication & Registration Controller
import { CONFIG } from '../config.js';

document.addEventListener('DOMContentLoaded', () => {
    initAuthAnimations();
    initPasswordToggle();
    initRoleSelectionFlow();
    loadCollegeCodes();
    initLoginForm();
    initRegisterForm();
});

/**
 * GSAP Entrance Animation
 */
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

/**
 * Password Visibility Toggle
 */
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

/**
 * Toast Notification System
 */
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icon = type === 'success' ? 'ph-check-circle' : 'ph-warning-circle';
    toast.innerHTML = `<i class="ph-bold ${icon}" style="font-size: 1.2rem;"></i> <span>${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 10);

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

/**
 * Role Selection Flow (Cards -> Form) for both Login & Registration
 */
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

    // Registration specific fields
    const fieldsPerson = document.getElementById('fields-person');
    const fieldsCollege = document.getElementById('fields-college');
    const fName = document.getElementById('reg-person-first-name');
    const lName = document.getElementById('reg-person-last-name');
    const pColCode = document.getElementById('reg-person-college-code');
    const cName = document.getElementById('reg-college-name');
    const cCode = document.getElementById('reg-college-code-input');
    const cLoc = document.getElementById('reg-college-location');

    if (!roleCards.length || !selectionView || !formView) return;

    roleCards.forEach(card => {
        card.addEventListener('click', () => {
            const role = card.getAttribute('data-role');
            if (roleInput) roleInput.value = role;

            // Update UI text for Register vs Login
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

                // Toggle Field Containers
                const isPerson = (role === 'student' || role === 'coordinator');
                if (fieldsPerson) fieldsPerson.style.display = isPerson ? 'block' : 'none';
                if (fieldsCollege) fieldsCollege.style.display = !isPerson ? 'block' : 'none';

                // Toggle Required constraints
                if (fName) fName.required = isPerson;
                if (lName) lName.required = isPerson;
                if (pColCode) pColCode.required = isPerson;

                if (cName) cName.required = !isPerson;
                if (cCode) cCode.required = !isPerson;
                if (cLoc) cLoc.required = !isPerson;
            } else {
                // LOGIN PAGE
                if (role === 'student') {
                    formTitle.textContent = 'Student Portal Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in with your registered student credentials';
                    submitBtnSpan.textContent = 'Sign In as Student';
                } else if (role === 'coordinator') {
                    formTitle.textContent = 'Faculty Coordinator Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in to manage college data & approvals';
                    submitBtnSpan.textContent = 'Sign In as Faculty';
                } else if (role === 'college') {
                    formTitle.textContent = 'College Admin Login';
                    if (formSubtitle) formSubtitle.textContent = 'Sign in to manage your college hub';
                    submitBtnSpan.textContent = 'Sign In as Admin';
                }
            }

            // View Transition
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


/**
 * Fetch and populate available College Codes from Backend API
 */
async function loadCollegeCodes() {
    const select = document.getElementById('reg-person-college-code');
    if (!select) return;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/college/public/codes`);
        if (!response.ok) throw new Error('Failed to fetch colleges');

        const colleges = await response.json();

        if (!colleges || colleges.length === 0) {
            select.innerHTML = `<option value="" disabled selected>No active colleges found (Register a College first)</option>`;
            return;
        }

        select.innerHTML = `
            <option value="" disabled selected>Choose your institution...</option>
            ${colleges.map(col => `
                <option value="${col.code}">${col.name} (Code: ${col.code})</option>
            `).join('')}
        `;
    } catch (error) {
        console.error('Error loading college codes:', error);
        select.innerHTML = `<option value="" disabled selected>Unable to load colleges. Ensure API is running.</option>`;
    }
}

/**
 * Login Handler
 */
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

        submitBtn.disabled = true;
        submitBtn.innerHTML = `<span>Authenticating...</span> <i class="ph-bold ph-spinner ph-spin"></i>`;

        let endpoint = '';
        if (role === 'college') {
            endpoint = `${CONFIG.API_BASE_URL}/auth/college/login`;
        } else if (role === 'coordinator') {
            endpoint = `${CONFIG.API_BASE_URL}/auth/coordinator/login`;
        } else if (role === 'student') {
            endpoint = `${CONFIG.API_BASE_URL}/auth/student/login`;
        }

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || 'Login failed. Please check credentials.');
            }

            // Save Token & Session Info
            localStorage.setItem('auth_token', data.access_token);
            localStorage.setItem('token_type', data.token_type);
            localStorage.setItem('user_role', data.entity_type);
            localStorage.setItem('user_id', data.entity_id);

            // Fetch User Profile via /auth/me
            try {
                const profileRes = await fetch(`${CONFIG.API_BASE_URL}/auth/me`, {
                    headers: {
                        'Authorization': `Bearer ${data.access_token}`
                    }
                });
                if (profileRes.ok) {
                    const profileData = await profileRes.json();
                    localStorage.setItem('user_profile', JSON.stringify(profileData));
                }
            } catch (err) {
                console.warn('Could not fetch user profile details:', err);
            }

            showToast(`Login successful! Redirecting to portal...`, 'success');

            // Redirect based on role
            setTimeout(() => {
                if (data.entity_type === 'college') {
                    window.location.href = 'dashboard-admin.html';
                } else if (data.entity_type === 'coordinator') {
                    window.location.href = 'dashboard-coordinator.html';
                } else {
                    window.location.href = 'dashboard-student.html';
                }
            }, 1200);

        } catch (error) {
            showToast(error.message, 'error');
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<span>Sign In to Portal</span> <i class="ph-bold ph-arrow-right"></i>`;
        }
    });
}

/**
 * Registration Handler
 */
function initRegisterForm() {
    const form = document.getElementById('register-form');
    const submitBtn = document.getElementById('register-submit-btn');
    const submitBtnSpan = document.querySelector('#register-submit-btn span');

    if (!form || !submitBtn) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const role = document.getElementById('register-role').value;
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const originalBtnText = submitBtnSpan ? submitBtnSpan.textContent : 'Submit';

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

                if (role === 'student') {
                    endpoint = `${CONFIG.API_BASE_URL}/auth/student/register`;
                    payload = {
                        full_name: fullName,
                        email,
                        password,
                        college_code: collegeCode
                    };
                } else {
                    endpoint = `${CONFIG.API_BASE_URL}/auth/coordinator/register`;
                    payload = {
                        full_name: fullName,
                        email,
                        password,
                        college_code: collegeCode
                    };
                }
            } else if (role === 'college') {
                const name = document.getElementById('reg-college-name').value.trim();
                const code = document.getElementById('reg-college-code-input').value.trim().toUpperCase();
                const location = document.getElementById('reg-college-location').value.trim();
                const description = document.getElementById('reg-college-desc').value.trim() || null;

                if (!name || !code || !location) {
                    throw new Error('Please fill in College Name, College Code, and Location.');
                }

                endpoint = `${CONFIG.API_BASE_URL}/auth/college/register`;
                payload = {
                    name,
                    code,
                    email,
                    password,
                    location,
                    description
                };
            }

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || 'Registration failed. Please check your inputs.');
            }

            showToast('Registration successful! Redirecting to login...', 'success');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 1500);

        } catch (error) {
            showToast(error.message, 'error');
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<span>${originalBtnText}</span> <i class="ph-bold ph-arrow-right"></i>`;
        }
    });
}
