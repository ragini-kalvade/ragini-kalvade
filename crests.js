// Crests — the Experience section's sigils.
//
// One crest stands in for the section's tab rail: an eye at the core, four
// charm sockets on the ring around it (one per role, each holding that
// company's logo), thorn-crowned and ringed with runes. Picking a socket
// equips that role. The geometry lives inline in the markup and the selected
// look lives in CSS; this file only decides when the crest draws itself, how
// a newly equipped charm announces itself, and how the runes answer the
// cursor.
//
// Three behaviours, in the order a visitor meets them:
//
//   1. Draw-on. A crest is dashed out until it earns an `is-drawn` class, at
//      which point CSS walks the dash offset back to zero, layer by layer —
//      thorns, ring, spokes, core, runes, and the charms seat themselves
//      last. It waits until the section is actually on screen.
//
//   2. Idle glow. Every charm carries an ember so all four read as live
//      choices, cool and out of phase, with the equipped one breathing gold.
//      That part is pure CSS; the one-off flare on the charm you just picked
//      is a class this file adds and takes back off.
//
//   3. Parallax. The rune rings drift toward the pointer, the outer pair
//      further than the inner, which gives the flat sigil a little depth. One
//      listener for the whole section, coalesced into a single frame, writing
//      only custom properties that feed `transform`.
//
// Everything here is motion, so `prefers-reduced-motion` turns all of it off:
// the crests render fully drawn and still, and no pointer listener is attached.

(() => {
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

    // How far the outer rune ring travels, in px, at the edge of the crest.
    const DRIFT = 9;

    // Matches the crestEquip keyframes' duration in the stylesheet.
    const EQUIP_MS = 620;

    function init() {
        const section = document.getElementById('experience');
        if (!section) return;

        const crests = Array.from(section.querySelectorAll('.crest'));
        if (!crests.length) return;

        if (REDUCED_MOTION.matches) {
            // The stylesheet already renders these fully drawn; the class only
            // keeps the markup's state honest for anything else reading it.
            crests.forEach(crest => crest.classList.add('is-drawn'));
            return;
        }

        drawWhenVisible(section, crests);
        pulseOnTabChange(section);
        trackPointer(section, crests);
    }

    // The crest draws once the section comes into view, so a visitor who
    // lands further down the page still sees it happen.
    function drawWhenVisible(section, crests) {
        const reveal = () => crests.forEach(c => c.classList.add('is-drawn'));

        if (!('IntersectionObserver' in window)) {
            reveal();
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                observer.disconnect();
                reveal();
            });
        }, { threshold: 0.2 });

        observer.observe(section);
    }

    // app.js dispatches this as it equips a role. Stripping and re-adding the
    // class in the same task would be collapsed by the style engine, so force
    // a reflow between the two to make the animation restart.
    function pulseOnTabChange(section) {
        section.addEventListener('exp:panelchange', (event) => {
            const tab = event.detail && event.detail.tab;
            if (!tab) return;

            clearTimeout(tab._equipTimer);
            tab.classList.remove('is-equipping');
            void tab.getBoundingClientRect();
            tab.classList.add('is-equipping');

            // The class has to come back off or the charm stays stuck on the
            // flare keyframes and never returns to its idle glow. animationend
            // is the clean signal, but it never arrives if the animation is
            // cancelled or the tab is backgrounded mid-flare, so a timer backs
            // it up. Whichever lands first wins; the other is cancelled.
            const done = () => {
                clearTimeout(tab._equipTimer);
                tab.removeEventListener('animationend', done);
                tab.classList.remove('is-equipping');
            };
            tab.addEventListener('animationend', done);
            tab._equipTimer = setTimeout(done, EQUIP_MS + 120);
        });
    }

    // One pointer listener for the section, one frame per move. The pointer's
    // position relative to the crest's own centre, as -1..1 across its radius,
    // becomes the --crest-px/--crest-py that the stylesheet scales per depth
    // ring. The crest is its own frame of reference here because it is a fixed
    // square sitting in the sidebar, so the drift is symmetric by construction.
    function trackPointer(section, crests) {
        let frame = 0;
        let pointer = null;

        const apply = () => {
            frame = 0;
            if (!pointer) return;

            const crest = crests[0];

            // SVG elements have no offsetParent, so measure instead.
            const box = crest.getBoundingClientRect();
            if (!box.width) return;

            const nx = clamp((pointer.x - (box.left + box.width / 2)) / (box.width / 2), -1, 1);
            const ny = clamp((pointer.y - (box.top + box.height / 2)) / (box.height / 2), -1, 1);

            crest.style.setProperty('--crest-px', `${(nx * DRIFT).toFixed(2)}px`);
            crest.style.setProperty('--crest-py', `${(ny * DRIFT).toFixed(2)}px`);
        };

        section.addEventListener('pointermove', (event) => {
            if (event.pointerType === 'touch') return;
            pointer = { x: event.clientX, y: event.clientY };
            if (!frame) frame = requestAnimationFrame(apply);
        }, { passive: true });

        // Let the runes fall back to centre when the cursor leaves.
        section.addEventListener('pointerleave', () => {
            pointer = null;
            crests.forEach(crest => {
                crest.style.removeProperty('--crest-px');
                crest.style.removeProperty('--crest-py');
            });
        });
    }

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
