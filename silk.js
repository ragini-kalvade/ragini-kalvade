// Silk — the interactive background.
//
// A diorama rather than a particle field: a thorn-and-spire silhouette band along
// the bottom of the viewport, tapered roots and weighted silk strands hanging from
// the top, angled shafts of light with dust caught inside them, and ten silk
// strings strung across the whole of it.
//
// The strings are a violin, bowing a theme to itself — E D E C / D C D B /
// E D E A / G F E D, around 110bpm in A minor, over a drone that turns the
// harmony over underneath — inside a generated hall. Nobody plays it and nothing reacts to the cursor — it is
// scenery that happens to be an instrument. The strings you can hear are the
// strings you can see moving, because the melody is bowed through them.
//
// Sound is off until the visitor asks for it. Everything works silently: the
// violin plays visibly whether or not anyone is listening.
//
// The scenery is at full strength at the top and bottom of the page — where a
// visitor lands and where they finish — and fades back behind the veiled sections
// in between so it never competes with body copy. All colors come from the
// --silk-* tokens, so the whole thing follows the theme.

(() => {
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
    const SMALL_SCREEN = window.matchMedia('(max-width: 768px)');

    const SHAFT_COUNT = 3;
    const DUST_PER_SHAFT = 16;
    const ROOT_COUNT = 9;
    const STRAND_COUNT = 3;

    // Nothing improvises here, so the strings are tuned for the tune rather than
    // for safety: A2 E3 A3 B3 C4 D4 E4 F4 G4 A4, low on the left. The top seven
    // are exactly the notes the theme needs; the bottom two are its floor.
    const TUNING = [45, 52, 57, 59, 60, 62, 64, 65, 67, 69];
    const A2 = 0, E3 = 1, A3 = 2, B3 = 3, C4 = 4, D4 = 5, E4 = 6, F4 = 7, G4 = 8, A4 = 9;

    // E D E C / D C D B / E D E A / G F E D, as [string, beats]. The rhythm is
    // the whole character of it: three notes hurrying into one that sits down.
    const THEME = [
        [[E4, 1], [D4, 0.5], [E4, 0.5], [C4, 2]],
        [[D4, 1], [C4, 0.5], [D4, 0.5], [B3, 2]],
        [[E4, 1], [D4, 0.5], [E4, 0.5], [A4, 2]],
        [[G4, 1], [F4, 0.5], [E4, 0.5], [D4, 2]]
    ];
    const HALF_WAY = 2;         // phrases in a cut-short statement

    // The drone moves A — F — C — G underneath, which recolours the theme as
    // i, VI, III and VII of A minor without a single note of it changing.
    const DRONE_ROOTS = [45, 41, 48, 43];

    const WOBBLE_HZ = 9;        // visual buzz of a bowed string; the pitch is in the voice
    const SEGMENTS = 18;        // polyline samples per string

    const BOW_IDLE = 30000;     // ms before a silent bow voice is torn down
    const BOW_GAIN = 0.5;

    // The hall, and the violin playing itself inside it.
    const HALL_SECONDS = 3.6;
    const HALL_DECAY = 2.4;
    const HALL_MIX = 1.1;       // a unit-energy IR averages |H| ~0.8, so this is wet ~= dry
    const DRONE_GAIN = 0.11;
    const DRONE_GLIDE = 1.6;        // s to slide between roots
    // The theme, played slowly and softly. Notes overlap a little, which in a
    // hall this size is what legato is.
    const THEME_PEAK = [0.24, 0.38];
    const BEAT = 60000 / 110;           // ms; the theme is around 110bpm
    const THEME_RUBATO = [0.96, 1.05];  // whole-statement tempo, drawn fresh each time
    const THEME_DRIFT = 45;             // ms of give on each onset, so it is not a grid
    const THEME_BREATH = 520;           // ms of extra air between phrases
    const THEME_REST = [9000, 16000];   // ms of silence between statements — most of the time it is quiet
    const THEME_LEAD_IN = 2400;         // ms before it starts at all
    const UNDERNOTE_CHANCE = 0.4;       // a held note beneath a statement
    const CUT_SHORT_EVERY = 3;          // every third statement is left unfinished
    const CHORD_LENGTH = [21000, 34000];

    const OFFER_DELAY = 5200;       // ms before the sound control appears
    const MASTER_GAIN = 0.13;       // quiet by design
    const SOUND_KEY = 'silk-sound';

    const SCENERY_FLOOR = 0.22; // how much scenery survives mid-page

    const canvas = document.createElement('canvas');
    canvas.id = 'silk-bg';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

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

    const voices = { notes: [], chordAt: 0, chord: -1, drone: null };
    const theme = {
        phrase: 0, note: 0, nextAt: 0, statements: 0,
        resting: true, peak: 0.3, tempo: 1, full: true
    };
    let offerAt = 0;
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

    function drawWash(now, scrollY) {
        if (washFrame % 6 === 0) {
            const w = washCanvas.width;
            const h = washCanvas.height;
            washCtx.clearRect(0, 0, w, h);

            const blobs = [
                { color: palette.wash1, fx: 0.22, fy: 0.3, r: 0.85, depth: 0.1, speed: 0.00007 },
                { color: palette.wash2, fx: 0.78, fy: 0.62, r: 0.7, depth: 0.25, speed: 0.00011 },
                { color: palette.wash3, fx: 0.5, fy: 0.95, r: 1.1, depth: 0.45, speed: 0.00005 }
            ];

            blobs.forEach((blob, i) => {
                const drift = Math.sin(now * blob.speed + i * 2.1) * 0.06;
                const cx = (blob.fx + drift) * w;
                const parallax = ((scrollY * blob.depth) % (h * 2)) / 2;
                const cy = (blob.fy * h) - parallax * 0.5;
                const radius = blob.r * Math.max(w, h);
                const gradient = washCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
                gradient.addColorStop(0, rgba(blob.color, 1));
                gradient.addColorStop(1, rgba(blob.color, 0));
                washCtx.fillStyle = gradient;
                washCtx.fillRect(0, 0, w, h);
            });
        }
        washFrame += 1;
        ctx.drawImage(washCanvas, 0, 0, W, H);
    }

    // ---------------------------------------------------------------- violin

    const audio = { ctx: null, input: null, enabled: false };

    function midiToFreq(midi) {
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    // Karplus-Strong: a noise burst circulating through a delay line one period
    // long, averaged with its neighbour on every lap so the high partials die
    // first — which is what makes a plucked string sound plucked.
    // Decaying noise is a perfectly good impulse response, and a convolution
    // does more for this than any other twenty lines here: without a hall the
    // violin is inside your head rather than at the far end of somewhere large.
    //
    // The tail is polynomial rather than the more obvious exponential, and there
    // is no pre-delay, because a finite noise IR is also a random comb filter:
    // measured across the eight string pitches, this shape varies the wet level
    // by 2.3x, while exp(-4.5t) varies it by 5.4x and a pre-delay pushes it past
    // 10x — which is loud notes and dry notes rather than a room. Normalised to
    // unit energy so the wet level does not depend on the length or the decay.
    function makeHall(audioCtx) {
        const rate = audioCtx.sampleRate;
        const length = Math.round(rate * HALL_SECONDS);
        const impulse = audioCtx.createBuffer(2, length, rate);

        for (let channel = 0; channel < 2; channel += 1) {
            const data = impulse.getChannelData(channel);
            let energy = 0;
            for (let i = 0; i < length; i += 1) {
                const tail = Math.pow(1 - i / length, HALL_DECAY);
                const value = (Math.random() * 2 - 1) * tail;
                data[i] = value;
                energy += value * value;
            }
            const scale = energy > 0 ? 1 / Math.sqrt(energy) : 1;
            for (let i = 0; i < length; i += 1) data[i] *= scale;
        }
        return impulse;
    }

    function ensureAudio() {
        if (audio.ctx) return audio.ctx;
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;

        const audioCtx = new Ctor();
        const master = audioCtx.createGain();
        master.gain.value = MASTER_GAIN;

        const tone = audioCtx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = 3200;

        const hall = audioCtx.createConvolver();
        hall.buffer = makeHall(audioCtx);
        const hallSend = audioCtx.createGain();
        hallSend.gain.value = HALL_MIX;

        // Three bowed notes, a drone and a pizzicato can land together. Rather
        // than keeping the master low enough for that to be impossible, cap it.
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -6;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.25;

        tone.connect(master);
        tone.connect(hallSend);
        hallSend.connect(hall);
        hall.connect(master);
        master.connect(limiter);
        limiter.connect(audioCtx.destination);

        audio.ctx = audioCtx;
        audio.input = tone;
        return audioCtx;
    }

    // Two detuned sawtooths through a lowpass is the oldest bowed-string trick
    // there is, and it still works: the detuning gives the pair its shimmer and
    // the filter does the job of the body. The cutoff rides the bow speed, so a
    // faster stroke is brighter as well as louder — which is most of what makes
    // bowing sound like bowing. Built lazily, once, per string actually played.
    function bowVoice(string) {
        if (string.bow) return string.bow;
        const audioCtx = ensureAudio();
        if (!audioCtx) return null;

        const freq = midiToFreq(string.midi);
        const gain = audioCtx.createGain();
        gain.gain.value = 0;

        const body = audioCtx.createBiquadFilter();
        body.type = 'lowpass';
        body.frequency.value = 900;
        body.Q.value = 0.9;

        const a = audioCtx.createOscillator();
        a.type = 'sawtooth';
        a.frequency.value = freq;
        const b = audioCtx.createOscillator();
        b.type = 'sawtooth';
        b.frequency.value = freq;
        b.detune.value = 8;

        // A little vibrato, or it sounds like a synth pad rather than a player.
        const vibrato = audioCtx.createOscillator();
        vibrato.type = 'sine';
        vibrato.frequency.value = 5.4;
        const vibratoDepth = audioCtx.createGain();
        vibratoDepth.gain.value = 11;   // cents
        vibrato.connect(vibratoDepth);
        vibratoDepth.connect(a.detune);
        vibratoDepth.connect(b.detune);

        a.connect(body);
        b.connect(body);
        body.connect(gain);
        gain.connect(audio.input);
        a.start();
        b.start();
        vibrato.start();

        // Held so the voice can be torn down later; three oscillators per string
        // left running for the life of the page would add up.
        string.bow = { gain, body, nodes: [a, b, vibrato], idleSince: 0 };
        return string.bow;
    }

    // setTargetAtTime rather than a scheduled envelope: the bow is driven
    // continuously by the cursor, so it needs to chase a moving target without
    // clicking or accumulating scheduled events.
    function setBow(string, amount) {
        if (!audio.enabled) return;
        if (!string.bow && amount <= 0) return;   // never build a voice to silence it
        const voice = bowVoice(string);
        if (!voice || !audio.ctx) return;

        const at = audio.ctx.currentTime;
        voice.idleSince = amount > 0 ? 0 : performance.now();
        voice.gain.gain.setTargetAtTime(amount * BOW_GAIN, at, amount > 0 ? 0.045 : 0.1);
        voice.body.frequency.setTargetAtTime(700 + amount * 2300, at, 0.07);
    }

    function stopBow(string) {
        string.autoAmount = 0;
        setBow(string, 0);
        if (string.bow) string.bow.idleSince = performance.now();
    }

    // A voice that has been quiet for a while gives its oscillators back.
    function reapBow(string, now) {
        const voice = string.bow;
        if (!voice || string.autoAmount > 0 || !voice.idleSince || now - voice.idleSince < BOW_IDLE) return;
        for (const node of voice.nodes) {
            try { node.stop(); } catch (error) { /* already stopped */ }
        }
        string.bow = null;
    }

    function silenceAllBows() {
        for (const string of threads) stopBow(string);
    }

    // ------------------------------------------------------- it plays itself

    function between(range) {
        return range[0] + Math.random() * (range[1] - range[0]);
    }

    // Smoothstep, so notes swell and fall away instead of ramping.
    function ease(x) {
        return x * x * (3 - 2 * x);
    }

    // Two saws an octave apart under a low filter: not a violin, the room.
    function droneVoice() {
        if (voices.drone) return voices.drone;
        const audioCtx = ensureAudio();
        if (!audioCtx) return null;

        const gain = audioCtx.createGain();
        gain.gain.value = 0;
        const body = audioCtx.createBiquadFilter();
        body.type = 'lowpass';
        body.frequency.value = 420;
        body.Q.value = 0.7;

        const a = audioCtx.createOscillator();
        a.type = 'sawtooth';
        const b = audioCtx.createOscillator();
        b.type = 'sawtooth';
        b.detune.value = -6;

        a.connect(body);
        b.connect(body);
        body.connect(gain);
        gain.connect(audio.input);
        a.start();
        b.start();

        voices.drone = { gain, a, b };
        return voices.drone;
    }

    // The roots glide rather than cut, so the harmony turns over underneath
    // without anything announcing itself.
    function setChord(index) {
        voices.chord = index;
        if (!audio.enabled) return;
        const voice = droneVoice();
        if (!voice || !audio.ctx) return;

        const root = DRONE_ROOTS[((index % DRONE_ROOTS.length) + DRONE_ROOTS.length) % DRONE_ROOTS.length];
        const at = audio.ctx.currentTime;
        voice.a.frequency.setTargetAtTime(midiToFreq(root), at, DRONE_GLIDE);
        voice.b.frequency.setTargetAtTime(midiToFreq(root + 12), at, DRONE_GLIDE);
        voice.gain.gain.setTargetAtTime(DRONE_GAIN, at, 2.5);
    }

    function silenceDrone() {
        if (!voices.drone || !audio.ctx) return;
        voices.drone.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.6);
    }

    // Index into voices.notes for a string already sounding, or -1.
    function findNote(index) {
        for (let i = 0; i < voices.notes.length; i += 1) {
            if (voices.notes[i].index === index) return i;
        }
        return -1;
    }

    function endNote(position) {
        const note = voices.notes[position];
        voices.notes.splice(position, 1);
        const string = threads[note.index];
        if (!string) return;
        string.autoAmount = 0;
        setBow(string, 0);
    }

    // The theme repeats a note within a phrase (E D E C), and at this tempo the
    // first E is still sounding when the second arrives. Re-bowing from wherever
    // the note currently is swells into it instead of dipping to silence first.
    function startNote(now, index, peak, attack, hold, release) {
        if (index < 0 || index >= threads.length) return;
        const existing = findNote(index);
        const from = existing >= 0 ? threads[index].autoAmount : 0;
        if (existing >= 0) voices.notes.splice(existing, 1);
        voices.notes.push({ index, start: now, from, peak, attack, hold, release });
    }

    // Returns -1 once the note is spent.
    function noteAmount(note, now) {
        const age = now - note.start;
        if (age < note.attack) return note.from + ease(age / note.attack) * (note.peak - note.from);
        const sustained = note.attack + note.hold;
        if (age < sustained) return note.peak;
        const fading = (age - sustained) / note.release;
        return fading >= 1 ? -1 : ease(1 - fading) * note.peak;
    }

    function stopVoices() {
        for (let i = voices.notes.length - 1; i >= 0; i -= 1) endNote(i);
        silenceDrone();
    }

    // A bow takes a moment to grip, but a half-beat note has no moment to spare,
    // so the envelope is cut from the note's own length rather than fixed. The
    // release always outlasts the next onset, which is what makes it legato.
    function envelope(length) {
        return [
            clamp(length * 0.3, 90, 320),
            length * 0.55,
            length * 0.9 + 500
        ];
    }

    // One note of the theme per call, with the phrasing around it: a breath
    // between phrases, a rest between statements, and every third statement
    // stopped half way so it never settles into a loop.
    function advanceTheme(now) {
        if (now < theme.nextAt) return;

        if (theme.resting) {
            theme.resting = false;
            theme.phrase = 0;
            theme.note = 0;
            theme.peak = between(THEME_PEAK);
            theme.tempo = between(THEME_RUBATO);
            theme.full = theme.statements % CUT_SHORT_EVERY !== CUT_SHORT_EVERY - 1;
            theme.statements += 1;

            // Something held underneath, now and then, so the theme has a floor.
            if (Math.random() < UNDERNOTE_CHANCE) {
                startNote(now, Math.random() < 0.5 ? A3 : E3,
                    theme.peak * 0.5, 1700, 5200, 2800);
            }
        }

        const phrase = THEME[theme.phrase];
        const [index, beats] = phrase[theme.note];
        const length = beats * BEAT * theme.tempo;
        const [attack, hold, release] = envelope(length);
        startNote(now, index, theme.peak, attack, hold, release);
        theme.note += 1;
        theme.nextAt = now + length + (Math.random() - 0.5) * THEME_DRIFT;

        if (theme.note < phrase.length) return;

        theme.note = 0;
        theme.phrase += 1;
        theme.nextAt += THEME_BREATH;
        if (theme.phrase >= (theme.full ? THEME.length : HALF_WAY)) {
            theme.phrase = 0;
            theme.resting = true;
            theme.nextAt = now + between(THEME_REST);
        }
    }

    function updateVoices(now, delta) {
        if (REDUCED_MOTION.matches) {
            if (voices.notes.length) stopVoices();
            return;
        }

        if (voices.chord < 0 || now >= voices.chordAt) {
            setChord(voices.chord + 1);
            voices.chordAt = now + between(CHORD_LENGTH);
        }

        if (!theme.nextAt) theme.nextAt = now + THEME_LEAD_IN;
        advanceTheme(now);

        for (let i = voices.notes.length - 1; i >= 0; i -= 1) {
            const note = voices.notes[i];
            const string = threads[note.index];
            if (!string) {
                voices.notes.splice(i, 1);
                continue;
            }
            const amount = noteAmount(note, now);
            if (amount < 0) {
                endNote(i);
                continue;
            }
            string.autoAmount = amount;
            string.wobble += (delta / 1000) * WOBBLE_HZ * Math.PI * 2;
            setBow(string, amount);
        }
    }

    // ----------------------------------------------------------------- layers

    function buildThreads() {
        const random = makeRandom(20260605);
        // Every note of the theme is a string, so the count is the tuning, on
        // any screen. A phone gets fainter strings instead of fewer.
        const count = TUNING.length;
        const fade = SMALL_SCREEN.matches ? 0.7 : 1;
        const previous = threads;
        threads = Array.from({ length: count }, (_, i) => {
            const x = ((i + 0.5) / count) * W + (random() - 0.5) * (W / count) * 0.45;
            const old = previous[i];
            return {
                baseX: x,
                x: x,
                midi: TUNING[i],
                width: 0.7 + random() * 0.6,
                alpha: (0.24 + random() * 0.44) * fade,
                swayAmp: 7 + random() * 14,
                swaySpeed: 0.00016 + random() * 0.00022,
                phase: random() * Math.PI * 2,
                lit: random() < 0.18,
                // Carried across a resize: rebuilding a bow voice would both cut
                // the note it is in the middle of and leak its oscillators.
                autoAmount: old ? old.autoAmount : 0,
                bow: old ? old.bow : null,
                wobble: old ? old.wobble : 0
            };
        });
    }

    // A bowed string holds one arc and buzzes, so the whole shape is the first
    // mode scaled by how hard it is being bowed.
    function stringDisplacement(string) {
        return Math.sin(string.wobble) * 14 * string.autoAmount;
    }

    function drawThreads() {
        for (const string of threads) {
            const energy = string.autoAmount;
            const sounding = energy > 0.01;
            const color = sounding || string.lit ? palette.glow : palette.thread;
            const alpha = string.alpha * (string.lit ? 0.5 : 1) + energy * 0.5;

            ctx.strokeStyle = rgba(color, Math.min(alpha, 0.8));
            ctx.lineWidth = string.width + energy * 0.8;
            ctx.beginPath();
            if (sounding) {
                const bend = stringDisplacement(string);
                for (let i = 0; i <= SEGMENTS; i += 1) {
                    const t = i / SEGMENTS;
                    ctx.lineTo(string.x + bend * Math.sin(Math.PI * t), -40 + t * (H + 80));
                }
            } else {
                // A silent string is straight, so it costs two points.
                ctx.moveTo(string.x, -40);
                ctx.lineTo(string.x, H + 40);
            }
            ctx.stroke();
        }
    }

    // Over the content: only what is moving, and only as brightly as it is moving.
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

    function render(now) {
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
    }

    // ------------------------------------------------------------- lifecycle

    function build() {
        buildThreads();
        buildShafts();
        buildHangingElements();
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        W = window.innerWidth;
        H = window.innerHeight;

        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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

        if (!offerAt) offerAt = now + OFFER_DELAY;
        else if (now >= offerAt) revealToggle();

        updateVoices(now, delta);
        render(now);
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
        for (const string of threads) {
            string.autoAmount = 0;
            stopBow(string);
        }
        stopVoices();
        render(performance.now());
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
        if (label) label.textContent = audio.enabled ? 'violin on' : 'the background is a violin';
        soundToggle.setAttribute('aria-pressed', audio.enabled ? 'true' : 'false');
        soundToggle.setAttribute(
            'aria-label',
            audio.enabled ? 'Turn the background violin off' : 'Turn the background violin on'
        );
    }

    function revealToggle() {
        if (soundToggle) soundToggle.classList.add('is-visible');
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
                stopVoices();
                silenceAllBows();
                if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
                return;
            }
            // This click is the gesture that unlocks the context. Answer it with
            // a note, so turning it on tells you what you turned on.
            ensureAudio();
            if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
            // Open the hall, and start the theme from the top rather than from
            // wherever it had silently got to.
            setChord(Math.max(voices.chord, 0));
            theme.resting = true;
            theme.nextAt = performance.now() + 900;
        });

        // Somebody who already said yes keeps the control in view. Their
        // AudioContext still has to wait for a real gesture, though — a
        // pointermove does not count, so the first pluck would be silent.
        if (storedPreference()) {
            audio.enabled = true;
            revealToggle();
            const unlock = () => {
                ensureAudio();
                if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
            };
            window.addEventListener('pointerdown', unlock, { once: true });
            window.addEventListener('keydown', unlock, { once: true });
        }
        setSoundLabel();
        document.body.appendChild(soundToggle);
    }

    function mount() {
        if (canvas.isConnected) return;
        document.body.insertBefore(canvas, document.body.firstChild);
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
            stopVoices();
            silenceAllBows();
            if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend();
        } else {
            if (audio.ctx && audio.enabled && audio.ctx.state === 'suspended') audio.ctx.resume();
            if (!REDUCED_MOTION.matches) start();
        }
    });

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
