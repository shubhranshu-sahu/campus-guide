// home.js - Interactive GSAP & Micro-Interaction Engine

document.addEventListener('DOMContentLoaded', () => {
    initCustomCursor();
    initSpotlightCards();
    initHeroTilt();
    initHomeAnimations();
    initScrollAnimations();
});

/**
 * 1. Custom Interactive Cursor
 */
function initCustomCursor() {
    const cursorDot = document.getElementById('cursor-dot');
    const cursorFollower = document.getElementById('cursor-follower');

    if (!cursorDot || !cursorFollower) return;

    // Only enable on non-touch devices
    if (window.matchMedia('(pointer: coarse)').matches) {
        cursorDot.style.display = 'none';
        cursorFollower.style.display = 'none';
        return;
    }

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;

    window.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;

        // Instant dot positioning
        cursorDot.style.left = `${mouseX}px`;
        cursorDot.style.top = `${mouseY}px`;

        // Smooth GSAP follower interpolation
        if (typeof gsap !== 'undefined') {
            gsap.to(cursorFollower, {
                x: mouseX,
                y: mouseY,
                duration: 0.18,
                ease: 'power2.out'
            });
        }
    });

    // Expand cursor on interactive element hover
    const hoverElements = document.querySelectorAll('a, button, .spotlight-card, .step-card, .btn, .terminal-card');
    hoverElements.forEach((el) => {
        el.addEventListener('mouseenter', () => cursorFollower.classList.add('active'));
        el.addEventListener('mouseleave', () => cursorFollower.classList.remove('active'));
    });
}

/**
 * 2. Mouse-Following Spotlight on Cards
 */
function initSpotlightCards() {
    const cards = document.querySelectorAll('.spotlight-card, .step-card');
    cards.forEach((card) => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);
        });
    });
}

/**
 * 3. 3D Perspective Tilt on Hero Terminal
 */
function initHeroTilt() {
    const terminal = document.getElementById('hero-terminal');
    if (!terminal) return;

    terminal.addEventListener('mousemove', (e) => {
        const rect = terminal.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;

        const tiltX = (y / (rect.height / 2)) * -6; // max 6 deg
        const tiltY = (x / (rect.width / 2)) * 6;

        if (typeof gsap !== 'undefined') {
            gsap.to(terminal, {
                rotationX: tiltX,
                rotationY: tiltY,
                transformPerspective: 800,
                duration: 0.3,
                ease: 'power1.out'
            });
        }
    });

    terminal.addEventListener('mouseleave', () => {
        if (typeof gsap !== 'undefined') {
            gsap.to(terminal, {
                rotationX: 0,
                rotationY: 0,
                duration: 0.5,
                ease: 'power2.out'
            });
        }
    });
}

/**
 * 4. Hero Section Load Animations
 */
function initHomeAnimations() {
    if (typeof gsap === 'undefined') return;

    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

    const heroTitle = document.querySelector('.hero-title');
    const heroSubtitle = document.querySelector('.hero-subtitle');
    const heroCtas = document.querySelectorAll('.hero-cta');
    const heroTag = document.querySelector('.hero-tag');
    const heroVisual = document.querySelector('.hero-visual');
    const logo = document.querySelector('.logo');
    const navItems = document.querySelectorAll('.nav-item');

    if (logo) tl.from(logo, { opacity: 0, x: -25, duration: 0.6 }, 0);
    if (navItems.length > 0) tl.from(navItems, { opacity: 0, y: -10, duration: 0.5, stagger: 0.08 }, 0.1);
    if (heroTag) tl.from(heroTag, { opacity: 0, y: 15, duration: 0.5 }, 0.2);
    if (heroTitle) tl.from(heroTitle, { opacity: 0, y: 30, duration: 0.7 }, 0.3);
    if (heroSubtitle) tl.from(heroSubtitle, { opacity: 0, y: 20, duration: 0.7 }, 0.45);
    if (heroCtas.length > 0) tl.from(heroCtas, { opacity: 0, y: 20, duration: 0.5, stagger: 0.12 }, 0.6);
    if (heroVisual) tl.from(heroVisual, { opacity: 0, scale: 0.95, y: 30, duration: 0.8 }, 0.4);
}

/**
 * 5. ScrollTrigger Stagger Reveals
 */
function initScrollAnimations() {
    if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;

    gsap.registerPlugin(ScrollTrigger);

    // Feature Cards Stagger Reveal
    gsap.from('.spotlight-card', {
        scrollTrigger: {
            trigger: '.features-grid',
            start: 'top 80%',
            toggleActions: 'play none none none'
        },
        opacity: 0,
        y: 40,
        duration: 0.6,
        stagger: 0.12,
        ease: 'power2.out'
    });

    // Step Cards Stagger Reveal
    gsap.from('.step-card', {
        scrollTrigger: {
            trigger: '.steps-container',
            start: 'top 80%',
            toggleActions: 'play none none none'
        },
        opacity: 0,
        y: 40,
        duration: 0.7,
        stagger: 0.15,
        ease: 'power2.out'
    });

    // Stats Section Reveal
    gsap.from('.stat-item', {
        scrollTrigger: {
            trigger: '.stats-section',
            start: 'top 85%',
            toggleActions: 'play none none none'
        },
        opacity: 0,
        x: -20,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power2.out'
    });

    // Bottom CTA Box Reveal
    gsap.from('.cta-box', {
        scrollTrigger: {
            trigger: '.cta-section',
            start: 'top 80%',
            toggleActions: 'play none none none'
        },
        opacity: 0,
        scale: 0.95,
        y: 30,
        duration: 0.7,
        ease: 'power2.out'
    });
}

