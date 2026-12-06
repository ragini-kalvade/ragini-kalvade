// Title screen. Loaded un-deferred immediately after the #boot-screen markup so the clock
// starts at parse time -- the bottom-of-page scripts are all defer/module and run far too
// late to time the load.
//
// Progress is hybrid: real load signals drive the bar, but the screen is held a minimum beat
// so it reads instead of flashing past. Every signal carries its own timeout, and a timeout
// counts the signal as SATISFIED, never failed -- one slow CDN can never strand the bar.
// Dismissal always requires a deliberate press; that is the whole point of the screen.
(function () {
    'use strict';

    const root = document.documentElement;
    const screenEl = document.getElementById('boot-screen');
    if (!screenEl || root.classList.contains('boot-skip')) return;

    const waitEl = document.getElementById('boot-wait');
    const startEl = document.getElementById('boot-start');

    const MIN_VISIBLE_MS = 1200;
    const EXIT_MS = 560;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startedAt = performance.now();

    // label is shown while the signal is still pending; order here is the display priority.
    const signals = [
        { key: 'fonts',   weight: 0.20, timeout: 4000, label: 'loading typefaces' },
        { key: 'dom',     weight: 0.25, timeout: 6000, label: 'parsing document' },
        { key: 'globe',   weight: 0.20, timeout: 5000, label: 'mounting globe.js' },
        { key: 'assets',  weight: 0.25, timeout: 8000, label: 'warming silk + assets' },
        { key: 'portrait',weight: 0.10, timeout: 4000, label: 'decoding portrait' }
    ];

    const state = Object.create(null);
    signals.forEach((s) => { state[s.key] = 0; });

    const totalWeight = signals.reduce((sum, s) => sum + s.weight, 0);

    function settle(key) {
        if (state[key] === 1) return;
        state[key] = 1;
    }

    // Resolve `key` when `promise` settles (either way) or when its timeout elapses.
    function track(key, timeout, promise) {
        const timer = setTimeout(() => settle(key), timeout);
        const finish = () => { clearTimeout(timer); settle(key); };
        if (promise && typeof promise.then === 'function') {
            promise.then(finish, finish);
        } else {
            finish();
        }
    }

    signals.forEach((s) => {
        switch (s.key) {
            case 'fonts':
                track(s.key, s.timeout, document.fonts ? document.fonts.ready : null);
                break;

            case 'dom':
                track(s.key, s.timeout, document.readyState === 'loading'
                    ? new Promise((res) => document.addEventListener('DOMContentLoaded', res, { once: true }))
                    : null);
                break;

            case 'globe':
                // globe.js sets the flag as well as firing the event, since it can resolve
                // before this listener is attached.
                track(s.key, s.timeout, window.__globeReady
                    ? null
                    : new Promise((res) => window.addEventListener('globe:ready', res, { once: true })));
                break;

            case 'assets':
                track(s.key, s.timeout, document.readyState === 'complete'
                    ? null
                    : new Promise((res) => window.addEventListener('load', res, { once: true })));
                break;

            case 'portrait': {
                const img = new Image();
                img.src = 'media/photo.jpg';
                const decoded = img.decode
                    ? img.decode()
                    : new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
                track(s.key, s.timeout, decoded);
                break;
            }
        }
    });

    function pendingLabel() {
        for (const s of signals) {
            if (state[s.key] < 1) return s.label + '…';
        }
        return 'ready.';
    }

    let lastLabel = '';
    let ready = false;
    let done = false;

    // Nothing numeric is displayed any more -- the line just names whichever signal is
    // still outstanding, and the ticker decides when we are through.
    function tick() {
        const allSettled = signals.every((s) => state[s.key] === 1);
        const elapsed = performance.now() - startedAt;

        if (!allSettled) {
            const label = pendingLabel();
            if (label !== lastLabel) {
                lastLabel = label;
                waitEl.firstChild.nodeValue = label;
            }
        }

        if (allSettled && elapsed >= MIN_VISIBLE_MS) {
            arm();
            return;
        }
        requestAnimationFrame(tick);
    }

    // Input listeners attach only once loading is genuinely finished, so mashing keys during
    // the load cannot skip ahead.
    function arm() {
        if (ready) return;
        ready = true;

        // Both live in a fixed-height slot, so this crossfade shifts nothing above it.
        waitEl.classList.add('is-gone');
        startEl.hidden = false;
        // next frame, so the unhidden button actually transitions from opacity 0
        requestAnimationFrame(() => {
            requestAnimationFrame(() => startEl.classList.add('is-in'));
        });
        setTimeout(() => {
            try { startEl.focus({ preventScroll: true }); } catch (e) { startEl.focus(); }
        }, reduceMotion ? 0 : 180);

        screenEl.addEventListener('pointerdown', dismiss);
        startEl.addEventListener('click', dismiss);
        window.addEventListener('keydown', onKey);
    }

    // One soft swell on the press -- a door opening, not a fanfare. The press itself is the
    // user gesture browsers require, so the context can start here and nowhere earlier.
    // silk.js builds its own separate context lazily; two coexist fine and this one closes
    // itself. Honors silk.js's own SOUND_KEY, so an explicit mute there mutes this too.
    function playSwell() {
        if (reduceMotion) return;
        try {
            if (localStorage.getItem('silk-sound') === '0') return;
        } catch (e) {}

        try {
            const Ctor = window.AudioContext || window.webkitAudioContext;
            if (!Ctor) return;
            const ctx = new Ctor();
            const now = ctx.currentTime;

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1400, now);

            gain.connect(filter);
            filter.connect(ctx.destination);

            let last = null;
            [196, 294.4].forEach((freq) => {
                const osc = ctx.createOscillator();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now);
                osc.connect(gain);
                osc.start(now);
                osc.stop(now + 1.35);
                last = osc;
            });

            if (last) last.onended = () => { try { ctx.close(); } catch (e) {} };
        } catch (e) {
            // audio must never block the dismiss
        }
    }

    function onKey(e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        // Keep focus on the screen rather than letting Tab wander into the page behind it.
        if (e.key === 'Tab') {
            e.preventDefault();
            startEl.focus();
            return;
        }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' ||
            e.key === 'Escape' || e.key.length === 1) {
            e.preventDefault();
            dismiss();
        }
    }

    function dismiss() {
        if (done) return;
        done = true;

        screenEl.removeEventListener('pointerdown', dismiss);
        startEl.removeEventListener('click', dismiss);
        window.removeEventListener('keydown', onKey);

        playSwell();

        try { sessionStorage.setItem('rk-booted', '1'); } catch (e) {}

        root.classList.remove('booting');
        screenEl.classList.add('is-done');

        let removed = false;
        const remove = () => {
            if (removed) return;
            removed = true;
            if (screenEl.parentNode) screenEl.parentNode.removeChild(screenEl);
        };
        screenEl.addEventListener('transitionend', remove, { once: true });
        // transitionend does not fire under reduced motion or a background tab.
        setTimeout(remove, EXIT_MS + 120);
    }

    requestAnimationFrame(tick);
})();
