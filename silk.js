// Silk — the interactive background.
//
// A diorama rather than a particle field: a thorn-and-spire silhouette band along
// the bottom of the viewport, tapered roots and weighted silk strands hanging from
// the top, angled shafts of light with dust caught inside them, and silk strings
// that the cursor can catch, stretch and pluck.
//
// The strings are a harp. They are tuned low on the left to high on the right in
// A minor pentatonic, so a sweep across the page reads as a strum rather than as
// noise, and each note is synthesised by Karplus-Strong so the timbre is a real
// plucked string. Sound is off until the visitor asks for it, and the invitation
// only appears once they have plucked something — the visual works silently.
//
// The scenery is at full strength at the top and bottom of the page — where a
// visitor lands and where they finish — and fades back behind the veiled sections
// in between so it never competes with body copy. All colors come from the
// --silk-* tokens, so the whole thing follows the theme.

(() => {
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
    const SMALL_SCREEN = window.matchMedia('(max-width: 768px)');

    const THREAD_COUNT = 12;
    const SHAFT_COUNT = 3;
    const DUST_PER_SHAFT = 16;
    const ROOT_COUNT = 9;
    const STRAND_COUNT = 3;

    // A minor pentatonic, low on the left. MIDI note numbers.
    const TUNING = [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72];

    const CATCH = 24;           // px: how close the cursor comes before a string catches
    const MAX_PULL = 54;        // px: how far it stretches before it tears free
    const HOLD_TIMEOUT = 170;   // ms of stillness while held — let it go
    const RING_DECAY = 1150;    // ms for a plucked string to fall quiet
    const WOBBLE_HZ = 9;        // visual oscillation; the audible pitch is in the buffer
    const SEGMENTS = 18;        // polyline samples per string
    const MIN_VELOCITY = 0.12;  // below this it was a brush, not a pluck

    const PLUCKS_BEFORE_OFFER = 2;  // plucks before the sound invitation appears
    const MASTER_GAIN = 0.16;       // quiet by design
    const MAX_VOICES = 8;
    const SOUND_KEY = 'silk-sound';

    const STILL_DELAY = 4000;   // ms of stillness before the threads converge
    const STILL_RAMP = 1200;

    const SCENERY_FLOOR = 0.22; // how much scenery survives mid-page

    const canvas = document.createElement('canvas');
    canvas.id = 'silk-bg';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Idle strings live behind the sections, which are nearly opaque — so a
    // string being played would vanish the moment you scrolled off the hero.
    // This second canvas sits over the content and carries only the strings
    // that are actually moving. Subtle at rest, legible when you touch it.
    const stringCanvas = document.createElement('canvas');
    stringCanvas.id = 'silk-strings';
    stringCanvas.setAttribute('aria-hidden', 'true');
    const stringCtx = stringCanvas.getContext('2d', { alpha: true });

    // The skyline never changes shape between resizes, so it is rendered once and
    // blitted with a parallax offset instead of being re-pathed every frame.
    const sceneryCanvas = document.createElement('canvas');
    const sceneryCtx = sceneryCanvas.getContext('2d');

    // The wash only translates and drifts, so a quarter-res copy is plenty.
    const washCanvas = document.createElement('canvas');
    const washCtx = washCanvas.getContext('2d');
    const WASH_SCALE = 0.25;
    let washFrame = 0;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let threads = [];
    let shafts = [];
    let roots = [];
    let strands = [];
    let palette = null;
    let settledMote = null;

    const pointer = { x: -9999, y: -9999, px: -9999, active: false, lastMove: 0 };
    let stillness = 0;
    let arpeggio = null;
    let pluckCount = 0;
    let soundToggle = null;
    let rafId = null;
    let running = false;
    let lastFrame = 0;

    // Deterministic noise, so the scenery is the same shape on every resize of a
    // given width rather than reshuffling under the visitor.
    function makeRandom(seed) {
        let state = seed >>> 0;
        return () => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 4294967296;
        };
    }

    function clamp(value, min, max) {
        return value < min ? min : value > max ? max : value;
    }

    function parseRGBA(value, fallback) {
        const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?/.exec(value || '');
        if (!match) return fallback;
        return {
            r: +match[1],
            g: +match[2],
            b: +match[3],
            a: match[4] === undefined ? 1 : +match[4]
        };
    }

    function rgba(color, alphaScale = 1) {
        return `rgba(${color.r}, ${color.g}, ${color.b}, ${(color.a * alphaScale).toFixed(3)})`;
    }

    function readPalette() {
        const style = getComputedStyle(document.documentElement);
        const get = (name, fallback) => parseRGBA(style.getPropertyValue(name).trim(), fallback);
        palette = {
            wash1: get('--silk-wash-1', { r: 95, g: 179, b: 168, a: 0.13 }),
            wash2: get('--silk-wash-2', { r: 224, g: 163, b: 79, a: 0.09 }),
            wash3: get('--silk-wash-3', { r: 6, g: 20, b: 23, a: 0.55 }),
            thread: get('--silk-thread', { r: 232, g: 226, b: 212, a: 0.26 }),
            glow: get('--silk-glow', { r: 224, g: 163, b: 79, a: 0.75 }),
            near: get('--silk-near', { r: 2, g: 10, b: 11, a: 0.96 }),
            far: get('--silk-far', { r: 6, g: 23, b: 26, a: 0.88 }),
            shaft: get('--silk-shaft', { r: 226, g: 212, b: 172, a: 0.075 }),
            dust: get('--silk-dust', { r: 238, g: 226, b: 198, a: 0.62 })
        };
        washFrame = 0;
        drawScenery();
    }

    // ---------------------------------------------------------------- scenery

    // One thorn: a slender spike with concave flanks, so it reads as chitin
    // rather than as a mountain.
    function thorn(target, baseX, baseY, halfWidth, height, lean) {
        const tipX = baseX + lean;
        const tipY = baseY - height;
        target.moveTo(baseX - halfWidth, baseY);
        target.quadraticCurveTo(
            baseX - halfWidth * 0.32, baseY - height * 0.74,
            tipX, tipY
        );
        target.quadraticCurveTo(
            baseX + halfWidth * 0.32, baseY - height * 0.74,
            baseX + halfWidth, baseY
        );
        target.closePath();
    }

    const FLOOR_HEIGHT = 26;

    function buildSkylinePath(bandHeight, count, seed, tallEvery) {
        const random = makeRandom(seed);
        const path = new Path2D();
        // One thin shared floor, so the two ridges never show a flat shelf.
        const baseY = H - FLOOR_HEIGHT;
        path.rect(-80, baseY, W + 160, FLOOR_HEIGHT + 2);

        const step = (W + 160) / count;
        for (let i = 0; i < count; i += 1) {
            const baseX = -80 + step * (i + 0.5) + (random() - 0.5) * step * 0.5;
            const tall = i % tallEvery === 0;
            const height = bandHeight * (tall ? 0.78 + random() * 0.5 : 0.2 + random() * 0.4);
            const halfWidth = step * (tall ? 0.2 + random() * 0.12 : 0.26 + random() * 0.2);
            const lean = (random() - 0.5) * halfWidth * 0.8;
            thorn(path, baseX, baseY + 2, halfWidth, height, lean);
        }
        return path;
    }

    function drawScenery() {
        if (!palette || !W || !H) return;
        sceneryCtx.setTransform(1, 0, 0, 1, 0, 0);
        sceneryCtx.clearRect(0, 0, sceneryCanvas.width, sceneryCanvas.height);
        sceneryCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Capped so the tallest spire tip stays under ~17% of the viewport and
        // never climbs into the hero's body copy, which sits on no veil.
        const band = clamp(H * 0.1, 60, 120) * (SMALL_SCREEN.matches ? 0.7 : 1);

        // Far ridge: taller, hazier, sits behind.
        sceneryCtx.fillStyle = rgba(palette.far);
        sceneryCtx.fill(buildSkylinePath(band * 1.3, Math.round(W / 85) + 4, 20260601, 5));

        // Near ridge: shorter, spikier, near-black.
        sceneryCtx.fillStyle = rgba(palette.near);
        sceneryCtx.fill(buildSkylinePath(band, Math.round(W / 52) + 6, 20260602, 7));
    }

    function buildHangingElements() {
        const random = makeRandom(20260603);
        const scale = SMALL_SCREEN.matches ? 0.5 : 1;

        roots = Array.from({ length: Math.max(4, Math.round(ROOT_COUNT * scale)) }, (_, i) => ({
            x: ((i + 0.5) / Math.max(4, Math.round(ROOT_COUNT * scale))) * W + (random() - 0.5) * 70,
            halfWidth: 7 + random() * 16,
            length: clamp(H * (0.05 + random() * 0.1), 34, 120),
            lean: (random() - 0.5) * 26,
            swaySpeed: 0.00012 + random() * 0.00018,
            phase: random() * Math.PI * 2,
            near: random() < 0.45
        }));

        // Weighted strands: a silk line with a seed-weight on the end, swinging
        // like a pendulum. The most legible single motif in the whole scene.
        strands = Array.from({ length: Math.max(2, Math.round(STRAND_COUNT * scale)) }, (_, i) => ({
            x: (0.18 + i * 0.3) * W + (random() - 0.5) * 60,
            length: clamp(H * (0.1 + random() * 0.14), 70, 190),
            beadRadius: 2.4 + random() * 2.6,
            swaySpeed: 0.00022 + random() * 0.00026,
            amplitude: 14 + random() * 22,
            phase: random() * Math.PI * 2
        }));
    }

    function drawHanging(now, alpha) {
        if (alpha <= 0.01) return;

        roots.forEach((root) => {
            const sway = Math.sin(now * root.swaySpeed + root.phase) * 7;
            const path = new Path2D();
            const tipX = root.x + root.lean + sway;
            path.moveTo(root.x - root.halfWidth, -2);
            path.quadraticCurveTo(
                root.x - root.halfWidth * 0.3, root.length * 0.72,
                tipX, root.length
            );
            path.quadraticCurveTo(
                root.x + root.halfWidth * 0.3, root.length * 0.72,
                root.x + root.halfWidth, -2
            );
            path.closePath();
            ctx.fillStyle = rgba(root.near ? palette.near : palette.far, alpha);
            ctx.fill(path);
        });

        strands.forEach((strand) => {
            const swing = Math.sin(now * strand.swaySpeed + strand.phase) * strand.amplitude;
            const tipX = strand.x + swing;
            const tipY = strand.length;

            ctx.strokeStyle = rgba(palette.thread, alpha * 2.4);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(strand.x, -2);
            ctx.quadraticCurveTo(strand.x + swing * 0.35, tipY * 0.6, tipX, tipY);
            ctx.stroke();

            const glow = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, strand.beadRadius * 5);
            glow.addColorStop(0, rgba(palette.glow, 0.32 * alpha));
            glow.addColorStop(1, rgba(palette.glow, 0));
            ctx.fillStyle = glow;
            ctx.fillRect(
                tipX - strand.beadRadius * 5, tipY - strand.beadRadius * 5,
                strand.beadRadius * 10, strand.beadRadius * 10
            );

            ctx.fillStyle = rgba(palette.near, alpha);
            ctx.beginPath();
            ctx.ellipse(tipX, tipY, strand.beadRadius, strand.beadRadius * 1.5, 0, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // ----------------------------------------------------------- light shafts

    function buildShafts() {
        const random = makeRandom(20260604);
        const count = SMALL_SCREEN.matches ? 2 : SHAFT_COUNT;
        shafts = Array.from({ length: count }, (_, i) => {
            const originX = (0.14 + (i / count) * 0.72 + random() * 0.08) * W;
            const lean = (0.22 + random() * 0.3) * (random() < 0.5 ? -1 : 1);
            return {
                originX,
                topWidth: 26 + random() * 40,
                bottomWidth: 150 + random() * 190,
                length: H * (0.72 + random() * 0.4),
                lean,
                breathSpeed: 0.00024 + random() * 0.00028,
                phase: random() * Math.PI * 2,
                // Dust lives in shaft-local coordinates: t along it, u across it.
                dust: Array.from({ length: SMALL_SCREEN.matches ? 8 : DUST_PER_SHAFT }, () => ({
                    t: random(),
                    u: random() * 2 - 1,
                    r: 0.7 + random() * 1.5,
                    drift: 0.000018 + random() * 0.00005,
                    swayAmp: 0.08 + random() * 0.22,
                    swaySpeed: 0.0004 + random() * 0.0009,
                    phase: random() * Math.PI * 2
                }))
            };
        });
    }

    function drawShafts(now) {
        shafts.forEach((shaft) => {
            const breath = 0.6 + 0.4 * Math.sin(now * shaft.breathSpeed + shaft.phase);
            const topY = -40;
            const bottomY = topY + shaft.length;
            const bottomX = shaft.originX + shaft.lean * shaft.length;

            const gradient = ctx.createLinearGradient(shaft.originX, topY, bottomX, bottomY);
            gradient.addColorStop(0, rgba(palette.shaft, 1.15 * breath));
            gradient.addColorStop(0.55, rgba(palette.shaft, 0.5 * breath));
            gradient.addColorStop(1, rgba(palette.shaft, 0));

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.moveTo(shaft.originX - shaft.topWidth / 2, topY);
            ctx.lineTo(shaft.originX + shaft.topWidth / 2, topY);
            ctx.lineTo(bottomX + shaft.bottomWidth / 2, bottomY);
            ctx.lineTo(bottomX - shaft.bottomWidth / 2, bottomY);
            ctx.closePath();
            ctx.fill();

            // Dust is only visible where the light is.
            shaft.dust.forEach((mote) => {
                mote.t += mote.drift * 16;
                if (mote.t > 1) mote.t -= 1;

                const halfWidth = (shaft.topWidth + (shaft.bottomWidth - shaft.topWidth) * mote.t) / 2;
                const sway = Math.sin(now * mote.swaySpeed + mote.phase) * mote.swayAmp;
                const u = clamp(mote.u + sway, -1, 1);
                const x = shaft.originX + shaft.lean * shaft.length * mote.t + u * halfWidth;
                const y = topY + shaft.length * mote.t;
                if (y < -10 || y > H + 10) return;

                // Brightest mid-shaft, where the light is densest.
                const fade = Math.sin(mote.t * Math.PI);
                ctx.fillStyle = rgba(palette.dust, fade * breath * (1 - Math.abs(u) * 0.45));
                ctx.beginPath();
                ctx.arc(x, y, mote.r, 0, Math.PI * 2);
                ctx.fill();
            });
        });
    }

    // ----------------------------------------------------------------- layers

    // ------------------------------------------------------------------ harp

    const audio = { ctx: null, input: null, enabled: false, buffers: new Map(), voices: 0 };

    function midiToFreq(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    // Karplus-Strong: a noise burst circulating through a delay line one period
    // long, averaged with its neighbour on every lap so the high partials die
    // first — which is what makes a plucked string sound plucked.
    function renderPluck(audioCtx, freq) {
        const rate = audioCtx.sampleRate;
        const period = Math.max(2, Math.round(rate / freq));
        const length = Math.round(rate * 2.4);
        const buffer = audioCtx.createBuffer(1, length, rate);
        const data = buffer.getChannelData(0);

        // A softened burst. Raw white noise reads as a snare, not a string.
        let last = 0;
        for (let i = 0; i < period; i += 1) {
            last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
            data[i] = last;
        }
        for (let i = period; i < length; i += 1) {
            data[i] = (data[i - period] + data[i - period + 1]) * 0.5 * 0.9972;
        }
        // Fade the tail so the buffer never ends on a step.
        const fade = Math.round(rate * 0.4);
        for (let i = 0; i < fade; i += 1) {
            data[length - 1 - i] *= i / fade;
        }
        return buffer;
    }

    function ensureAudio() {
        if (audio.ctx) return audio.ctx;
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;

        const audioCtx = new Ctor();
        const master = audioCtx.createGain();
        master.gain.value = MASTER_GAIN;

        // A lowpass and a short feedback delay, so a pluck sounds like it
        // happened somewhere rather than in your skull.
        const tone = audioCtx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = 3200;

        const delay = audioCtx.createDelay(0.5);
        delay.delayTime.value = 0.21;
        const feedback = audioCtx.createGain();
        feedback.gain.value = 0.22;
        const wet = audioCtx.createGain();
        wet.gain.value = 0.3;

        tone.connect(master);
        tone.connect(delay);
        delay.connect(feedback);
        feedback.connect(delay);
        delay.connect(wet);
        wet.connect(master);
        master.connect(audioCtx.destination);

        audio.ctx = audioCtx;
        audio.input = tone;
        return audioCtx;
    }

    function playPluck(string, velocity) {
        if (!audio.enabled) return;
        const audioCtx = ensureAudio();
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();
        if (audio.voices >= MAX_VOICES) return;   // a strum, not a pile-up

        let buffer = audio.buffers.get(string.midi);
        if (!buffer) {
            buffer = renderPluck(audioCtx, midiToFreq(string.midi));
            audio.buffers.set(string.midi, buffer);
        }

        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        const gain = audioCtx.createGain();
        gain.gain.value = clamp(velocity, 0.1, 1) * 0.9;
        source.connect(gain);
        gain.connect(audio.input);
        audio.voices += 1;
        source.onended = () => { audio.voices = Math.max(0, audio.voices - 1); };
        source.start();
    }

    // ----------------------------------------------------------------- layers

    function buildThreads() {
        const random = makeRandom(20260605);
        const count = SMALL_SCREEN.matches ? 6 : THREAD_COUNT;
        const previous = threads;
        threads = Array.from({ length: count }, (_, i) => {
            const x = ((i + 0.5) / count) * W + (random() - 0.5) * (W / count) * 0.45;
            const old = previous[i];
            return {
                baseX: x,
                x: x,
                midi: TUNING[Math.min(i, TUNING.length - 1)],
                width: 0.7 + random() * 0.6,
                alpha: 0.24 + random() * 0.44,
                swayAmp: 7 + random() * 14,
                swaySpeed: 0.00016 + random() * 0.00022,
                phase: random() * Math.PI * 2,
                lit: random() < 0.18,
                // Play state, carried across a resize so a ringing string keeps ringing.
                held: false,
                holdT: 0.5,
                offset: 0,
                amp: old ? old.amp : 0,
                ring: old ? old.ring : 0,
                wobble: old ? old.wobble : 0
            };
        });
    }

    // While held, a string is a tent peaked where the cursor holds it. Once
    // released it decays through its first three modes, weighted the way an
    // ideal string's are for a pluck at that point — so a pluck near the end
    // sounds and looks brighter and thinner than one at the middle.
    function stringDisplacement(string, t) {
        const h = string.holdT;
        if (string.held) {
            return string.offset * (t < h ? t / h : (1 - t) / (1 - h));
        }
        if (string.ring <= 0.001) return 0;
        const w = string.wobble;
        const motion =
            Math.sin(Math.PI * h) * Math.sin(Math.PI * t) * Math.cos(w) +
            (Math.sin(2 * Math.PI * h) / 4) * Math.sin(2 * Math.PI * t) * Math.cos(w * 2) +
            (Math.sin(3 * Math.PI * h) / 9) * Math.sin(3 * Math.PI * t) * Math.cos(w * 3);
        return string.amp * string.ring * motion;
    }

    function release(string) {
        const velocity = Math.abs(string.offset) / MAX_PULL;
        string.held = false;
        string.amp = string.offset;
        string.offset = 0;
        string.wobble = 0;

        if (velocity > MIN_VELOCITY) {
            string.ring = 1;
            playPluck(string, velocity);
            countPluck();
        } else {
            string.ring = velocity;   // barely brushed — a twitch, no note
        }
    }

    function updateStrings(now, delta, interactive) {
        // A parked cursor must not hold a string open forever.
        const moving = pointer.active && now - pointer.lastMove < HOLD_TIMEOUT;
        const playable = interactive && !SMALL_SCREEN.matches;

        for (const string of threads) {
            const sway = Math.sin(now * string.swaySpeed + string.phase) * string.swayAmp;
            string.x = string.baseX + sway;

            if (string.held) {
                const reach = pointer.x - string.x;
                string.holdT = clamp((pointer.y + 40) / (H + 80), 0.05, 0.95);
                string.offset = clamp(reach, -MAX_PULL, MAX_PULL);
                // Dragged past its limit, or the cursor went quiet: let it go.
                if (!playable || !pointer.active || !moving || Math.abs(reach) >= MAX_PULL) {
                    release(string);
                }
            } else if (playable && moving) {
                // Test the whole pointer segment, not just where it landed — a
                // fast strum covers more than CATCH px in a single frame.
                const prev = pointer.px - string.x;
                const curr = pointer.x - string.x;
                const crossed = prev * curr <= 0 && Math.abs(pointer.x - pointer.px) > 0.5;
                if (crossed || Math.abs(curr) < CATCH) {
                    string.held = true;
                    string.ring = 0;
                    string.offset = clamp(curr, -MAX_PULL, MAX_PULL);
                    string.holdT = clamp((pointer.y + 40) / (H + 80), 0.05, 0.95);
                }
            }

            if (!string.held && string.ring > 0) {
                string.wobble += (delta / 1000) * WOBBLE_HZ * Math.PI * 2;
                string.ring = Math.max(0, string.ring - delta / RING_DECAY);
            }
        }
    }

    // The reward for standing still: the three strings nearest the cursor pluck
    // themselves, lowest first.
    function updateArpeggio(now) {
        if (stillness < 1 || !pointer.active) {
            arpeggio = null;
            return;
        }
        if (!arpeggio) {
            const queue = threads
                .map((string, i) => ({ i, distance: Math.abs(string.x - pointer.x) }))
                .sort((a, b) => a.distance - b.distance)
                .slice(0, 3)
                .map((entry) => entry.i)
                .sort((a, b) => a - b);
            arpeggio = { queue, next: now + 240 };
        }
        while (arpeggio.queue.length && now >= arpeggio.next) {
            const string = threads[arpeggio.queue.shift()];
            arpeggio.next = now + 330;
            if (!string || string.held) continue;
            string.holdT = 0.5;
            string.amp = 15;
            string.ring = 0.75;
            string.wobble = 0;
            playPluck(string, 0.28);
        }
    }

    function tracePath(target, string) {
        target.beginPath();
        for (let s = 0; s <= SEGMENTS; s += 1) {
            const t = s / SEGMENTS;
            target.lineTo(string.x + stringDisplacement(string, t), -40 + t * (H + 80));
        }
        target.stroke();
    }

    function stringEnergy(string) {
        return string.held ? Math.abs(string.offset) / MAX_PULL : string.ring;
    }

    function drawThreads() {
        for (const string of threads) {
            const energy = stringEnergy(string);
            const color = energy > 0.01 || string.lit ? palette.glow : palette.thread;
            const alpha = string.alpha * (string.lit ? 0.5 : 1) + energy * 0.45;

            ctx.strokeStyle = rgba(color, Math.min(alpha, 0.8));
            ctx.lineWidth = string.width + energy * 0.8;
            tracePath(ctx, string);
        }
    }

    // Over the content: only what is moving, and only as brightly as it is moving.
    function drawLiveStrings() {
        if (!stringCtx) return;
        stringCtx.clearRect(0, 0, W, H);

        for (const string of threads) {
            const energy = stringEnergy(string);
            if (energy <= 0.02) continue;
            stringCtx.strokeStyle = rgba(palette.glow, Math.min(energy * 0.75, 0.6));
            stringCtx.lineWidth = string.width + energy * 0.8;
            tracePath(stringCtx, string);
        }
    }

    // The reward for standing still: one amber mote settles on the cursor.
    function drawSettledMote(now) {
        if (stillness <= 0.01 || !pointer.active) {
            settledMote = null;
            return;
        }
        if (!settledMote) {
            settledMote = { x: pointer.x, y: pointer.y - 60 };
        }
        settledMote.x += (pointer.x - settledMote.x) * 0.04;
        settledMote.y += (pointer.y - settledMote.y) * 0.04;

        const breath = 0.7 + 0.3 * Math.sin(now * 0.0022);
        const radius = 26 * stillness * breath;
        const gradient = ctx.createRadialGradient(settledMote.x, settledMote.y, 0, settledMote.x, settledMote.y, radius);
        gradient.addColorStop(0, rgba(palette.glow, 0.5 * stillness));
        gradient.addColorStop(1, rgba(palette.glow, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(settledMote.x - radius, settledMote.y - radius, radius * 2, radius * 2);

        ctx.fillStyle = rgba(palette.glow, 0.9 * stillness);
        ctx.beginPath();
        ctx.arc(settledMote.x, settledMote.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Scenery is full strength where the page begins and ends, and recedes in
    // the middle so it never fights the body copy over the section veils.
    function sceneryStrength(scrollY) {
        const hero = document.getElementById('home');
        const heroHeight = hero ? hero.offsetHeight : H;
        const docHeight = Math.max(document.documentElement.scrollHeight, H + 1);

        const nearTop = clamp(1 - scrollY / (heroHeight * 0.85), 0, 1);
        const distanceToEnd = docHeight - (scrollY + H);
        const nearBottom = clamp(1 - distanceToEnd / (H * 0.7), 0, 1);

        const peak = SMALL_SCREEN.matches ? 0.5 : 1;
        return (SCENERY_FLOOR + (1 - SCENERY_FLOOR) * Math.max(nearTop, nearBottom)) * peak;
    }

    function render(now, interactive, delta) {
        const scrollY = window.scrollY || 0;
        const scenery = sceneryStrength(scrollY);

        ctx.clearRect(0, 0, W, H);
        drawWash(now, scrollY);
        drawShafts(now);

        // Blit the pre-rendered skyline with a shallow parallax lift.
        if (scenery > 0.01) {
            const lift = clamp(scrollY * 0.05, 0, 40);
            ctx.save();
            ctx.globalAlpha = scenery;
            ctx.drawImage(sceneryCanvas, 0, lift, W, H);
            ctx.restore();
        }

        drawHanging(now, scenery);
        drawThreads();
        if (interactive) drawSettledMote(now);
        drawLiveStrings();
    }

    // ------------------------------------------------------------- lifecycle

    function build() {
        buildThreads();
        buildShafts();
        buildHangingElements();
        settledMote = null;
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        W = window.innerWidth;
        H = window.innerHeight;

        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        stringCanvas.width = canvas.width;
        stringCanvas.height = canvas.height;
        if (stringCtx) stringCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        sceneryCanvas.width = canvas.width;
        sceneryCanvas.height = canvas.height;

        washCanvas.width = Math.max(1, Math.round(W * WASH_SCALE));
        washCanvas.height = Math.max(1, Math.round(H * WASH_SCALE));
        washFrame = 0;

        build();
        drawScenery();
    }

    function frame(now) {
        rafId = null;
        if (!running) return;

        const delta = Math.min(lastFrame ? now - lastFrame : 16, 50);
        lastFrame = now;

        const idle = pointer.active && now - pointer.lastMove > STILL_DELAY;
        if (idle) {
            stillness = Math.min(1, stillness + delta / STILL_RAMP);
        } else {
            stillness = Math.max(0, stillness - delta / 220);
        }

        updateStrings(now, delta, true);
        updateArpeggio(now);
        render(now, true, delta);
        rafId = requestAnimationFrame(frame);
    }

    function start() {
        if (running || REDUCED_MOTION.matches) return;
        running = true;
        lastFrame = 0;
        rafId = requestAnimationFrame(frame);
    }

    function stop() {
        running = false;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function paintStaticFrame() {
        stillness = 0;
        pointer.active = false;
        arpeggio = null;
        for (const string of threads) {
            string.held = false;
            string.ring = 0;
            string.offset = 0;
        }
        updateStrings(performance.now(), 16, false);
        render(performance.now(), false, 16);
    }

    // ------------------------------------------------------------ the offer

    function storedPreference() {
        try {
            return window.localStorage.getItem(SOUND_KEY) === '1';
        } catch (error) {
            return false;   // private window, blocked storage — just stay quiet
        }
    }

    function storePreference(on) {
        try {
            window.localStorage.setItem(SOUND_KEY, on ? '1' : '0');
        } catch (error) {
            // Nothing to do; the preference simply will not survive the session.
        }
    }

    function setSoundLabel() {
        if (!soundToggle) return;
        const label = soundToggle.querySelector('.silk-sound-label');
        if (label) label.textContent = audio.enabled ? 'harp on' : 'the background is a harp';
        soundToggle.setAttribute('aria-pressed', audio.enabled ? 'true' : 'false');
        soundToggle.setAttribute(
            'aria-label',
            audio.enabled ? 'Turn the background harp off' : 'Turn the background harp on'
        );
    }

    function revealToggle() {
        if (soundToggle) soundToggle.classList.add('is-visible');
    }

    // The invitation only appears once somebody has plucked a string. If they
    // never touch it, they are never asked.
    function countPluck() {
        if (pluckCount > PLUCKS_BEFORE_OFFER) return;
        pluckCount += 1;
        if (pluckCount >= PLUCKS_BEFORE_OFFER) revealToggle();
    }

    function buildSoundToggle() {
        if (REDUCED_MOTION.matches || SMALL_SCREEN.matches) return;

        soundToggle = document.createElement('button');
        soundToggle.type = 'button';
        soundToggle.className = 'silk-sound';
        soundToggle.innerHTML =
            '<span class="silk-sound-glyph" aria-hidden="true"></span>' +
            '<span class="silk-sound-label"></span>';

        soundToggle.addEventListener('click', () => {
            audio.enabled = !audio.enabled;
            storePreference(audio.enabled);
            setSoundLabel();
            if (!audio.enabled) {
                if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
                return;
            }
            // This click is the gesture that unlocks the context. Answer it with
            // a note, so turning it on tells you what you turned on.
            ensureAudio();
            if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
            const string = threads[Math.floor(threads.length / 2)];
            if (string) playPluck(string, 0.34);
        });

        // Somebody who already said yes keeps the control in view.
        if (storedPreference()) {
            audio.enabled = true;
            revealToggle();
        }
        setSoundLabel();
        document.body.appendChild(soundToggle);
    }

    function mount() {
        if (canvas.isConnected) return;
        document.body.insertBefore(canvas, document.body.firstChild);
        document.body.appendChild(stringCanvas);
        buildSoundToggle();
    }

    readPalette();
    resize();
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            resize();
            if (REDUCED_MOTION.matches) paintStaticFrame();
        }, 180);
    });

    document.addEventListener('themechange', () => {
        readPalette();
        if (REDUCED_MOTION.matches) paintStaticFrame();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            stop();
            if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
        } else {
            if (audio.ctx && audio.enabled && audio.ctx.state === 'suspended') audio.ctx.resume();
            if (!REDUCED_MOTION.matches) start();
        }
    });

    if (!SMALL_SCREEN.matches) {
        window.addEventListener('pointermove', (event) => {
            if (event.pointerType === 'touch') return;
            pointer.px = pointer.active ? pointer.x : event.clientX;
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.active = true;
            pointer.lastMove = performance.now();
        }, { passive: true });

        window.addEventListener('pointerleave', () => {
            pointer.active = false;
        });
    }

    function applyMotionPreference() {
        if (REDUCED_MOTION.matches) {
            stop();
            paintStaticFrame();
        } else {
            start();
        }
    }

    REDUCED_MOTION.addEventListener('change', applyMotionPreference);
    SMALL_SCREEN.addEventListener('change', () => {
        resize();
        if (REDUCED_MOTION.matches) paintStaticFrame();
    });

    applyMotionPreference();
})();
