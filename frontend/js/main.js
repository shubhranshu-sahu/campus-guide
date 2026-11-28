import { CONFIG } from './config.js';

document.addEventListener('DOMContentLoaded', () => {
    console.log(`Loaded ${CONFIG.APP_NAME} UI Engine`);
    initMobileMenu();
});

/**
 * Initializes the mobile navigation toggle.
 */
function initMobileMenu() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const mobileNav = document.getElementById('mobile-nav');

    if (menuBtn && mobileNav) {
        menuBtn.addEventListener('click', () => {
            const isExpanded = menuBtn.getAttribute('aria-expanded') === 'true';
            menuBtn.setAttribute('aria-expanded', !isExpanded);
            
            if (!isExpanded) {
                // Open menu
                mobileNav.classList.remove('hidden');
                // Optional: add a simple GSAP animation if GSAP is loaded globally
                if (typeof gsap !== 'undefined') {
                    gsap.fromTo(mobileNav, { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" });
                }
            } else {
                // Close menu
                if (typeof gsap !== 'undefined') {
                    gsap.to(mobileNav, { 
                        opacity: 0, 
                        y: -20, 
                        duration: 0.2, 
                        ease: "power2.in",
                        onComplete: () => mobileNav.classList.add('hidden')
                    });
                } else {
                    mobileNav.classList.add('hidden');
                }
            }
        });
    }
}
