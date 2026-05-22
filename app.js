/* ==========================================================================
   Aetheris Interactive Core Logic
   Includes: Particle Physics Engine, Web Audio Synthesizer, 
             Drum Step Sequencer, Visual Audio Analyzer, UI Handlers.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------------------------
    // 1. UI Elements & Global Variables
    // ----------------------------------------------------------------------
    const canvas = document.getElementById('particle-canvas');
    const ctx = canvas.getContext('2d');
    
    // UI Sliders & Stats
    const sliderCount = document.getElementById('slider-count');
    const valCount = document.getElementById('val-count');
    const sliderSpeed = document.getElementById('slider-speed');
    const valSpeed = document.getElementById('val-speed');
    const sliderTrail = document.getElementById('slider-trail');
    const valTrail = document.getElementById('val-trail');
    
    const sliderAttack = document.getElementById('slider-attack');
    const valAttack = document.getElementById('val-attack');
    const sliderRelease = document.getElementById('slider-release');
    const valRelease = document.getElementById('val-release');
    const sliderFilter = document.getElementById('slider-filter');
    const valFilter = document.getElementById('val-filter');
    const sliderDelay = document.getElementById('slider-delay');
    const valDelay = document.getElementById('val-delay');
    
    const statFps = document.getElementById('stat-fps');
    const statResonance = document.getElementById('stat-resonance');
    const audioBanner = document.getElementById('audio-banner');

    // Preset & Interaction
    const selPreset = document.getElementById('sel-physics-preset');
    const interactionModes = document.querySelectorAll('.mode-btn');

    // ----------------------------------------------------------------------
    // 2. Audio Context & Synthesizer Setup (Web Audio API)
    // ----------------------------------------------------------------------
    let audioCtx = null;
    let mainGain = null;
    let biquadFilter = null;
    let delayNode = null;
    let delayFeedback = null;
    let analyser = null;
    let analyserBuffer = null;

    // Synth Parameters
    const synthParams = {
        waveType: 'sine',
        attack: 0.1,  // seconds
        release: 0.5, // seconds
        filterFreq: 2000,
        delayFeedbackLevel: 0.3
    };

    // Keyboard Setup
    const keyboardNotes = [
        { key: 'A', note: 'A4', freq: 440.00, isBlack: false },
        { key: 'W', note: 'A#4', freq: 466.16, isBlack: true },
        { key: 'S', note: 'B4', freq: 493.88, isBlack: false },
        { key: 'D', note: 'C5', freq: 523.25, isBlack: false },
        { key: 'E', note: 'C#5', freq: 554.37, isBlack: true },
        { key: 'F', note: 'D5', freq: 587.33, isBlack: false },
        { key: 'T', note: 'D#5', freq: 622.25, isBlack: true },
        { key: 'G', note: 'E5', freq: 659.25, isBlack: false },
        { key: 'H', note: 'F5', freq: 698.46, isBlack: false },
        { key: 'U', note: 'F#5', freq: 739.99, isBlack: true },
        { key: 'J', note: 'G5', freq: 783.99, isBlack: false },
        { key: 'I', note: 'G#5', freq: 830.61, isBlack: true },
        { key: 'K', note: 'A5', freq: 880.00, isBlack: false },
        { key: 'O', note: 'A#5', freq: 932.33, isBlack: true },
        { key: 'L', note: 'B5', freq: 987.77, isBlack: false }
    ];

    const initAudio = () => {
        if (audioCtx) return;
        
        // Create context
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        // Analyser for visual feedback
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64; // Small size for fast dynamic values
        analyserBuffer = new Uint8Array(analyser.frequencyBinCount);
        
        // Main Volume
        mainGain = audioCtx.createGain();
        mainGain.gain.setValueAtTime(0.6, audioCtx.currentTime);

        // Lowpass Filter
        biquadFilter = audioCtx.createBiquadFilter();
        biquadFilter.type = 'lowpass';
        biquadFilter.frequency.setValueAtTime(synthParams.filterFreq, audioCtx.currentTime);

        // Delay Effect
        delayNode = audioCtx.createDelay(1.0);
        delayNode.delayTime.setValueAtTime(0.3, audioCtx.currentTime); // 300ms echo
        
        delayFeedback = audioCtx.createGain();
        delayFeedback.gain.setValueAtTime(synthParams.delayFeedbackLevel, audioCtx.currentTime);

        // Routing: Synth -> Filter -> MainGain -> Delay -> Analyser -> Output
        //                     |                     ^
        //                     v---------------------| (Feedback Loop)
        biquadFilter.connect(mainGain);
        
        // Delay feedback routing
        mainGain.connect(delayNode);
        delayNode.connect(delayFeedback);
        delayFeedback.connect(delayNode);
        
        // Connect both main and delay output to analyser
        mainGain.connect(analyser);
        delayNode.connect(analyser);
        
        analyser.connect(audioCtx.destination);
        
        // Hide startup banner
        audioBanner.classList.add('hidden');
    };

    // Unlock audio context on any user interaction
    const userUnlockAudio = () => {
        if (!audioCtx) {
            initAudio();
        } else if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    };
    window.addEventListener('click', userUnlockAudio);
    window.addEventListener('keydown', userUnlockAudio);

    // Dynamic Noise Buffer for drums (Snare/Hihat)
    let noiseBuffer = null;
    const getNoiseBuffer = () => {
        if (noiseBuffer) return noiseBuffer;
        if (!audioCtx) return null;
        
        const size = audioCtx.sampleRate * 1.5; // 1.5 seconds
        noiseBuffer = audioCtx.createBuffer(1, size, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < size; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return noiseBuffer;
    };

    // Play Synth Note function
    const playNote = (frequency) => {
        if (!audioCtx) initAudio();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const oscGain = audioCtx.createGain();

        osc.type = synthParams.waveType;
        osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);

        // ADSR Envelope
        const now = audioCtx.currentTime;
        oscGain.gain.setValueAtTime(0, now);
        // Attack
        oscGain.gain.linearRampToValueAtTime(0.5, now + synthParams.attack);
        // Release
        oscGain.gain.setValueAtTime(0.5, now + synthParams.attack + 0.1);
        oscGain.gain.exponentialRampToValueAtTime(0.0001, now + synthParams.attack + 0.1 + synthParams.release);

        osc.connect(oscGain);
        oscGain.connect(biquadFilter);

        osc.start(now);
        osc.stop(now + synthParams.attack + 0.1 + synthParams.release + 0.1);
    };

    // Render virtual keyboard
    const visualKeyboard = document.getElementById('visual-keyboard');
    const renderKeyboard = () => {
        visualKeyboard.innerHTML = '';
        keyboardNotes.forEach(kn => {
            const keyEl = document.createElement('div');
            keyEl.className = `key ${kn.isBlack ? 'black' : ''}`;
            keyEl.dataset.key = kn.key;
            keyEl.innerHTML = `${kn.note}<span>${kn.key}</span>`;
            
            // Mouse playing
            keyEl.addEventListener('mousedown', () => {
                playNote(kn.freq);
                keyEl.classList.add('pressed');
            });
            keyEl.addEventListener('mouseup', () => keyEl.classList.remove('pressed'));
            keyEl.addEventListener('mouseleave', () => keyEl.classList.remove('pressed'));
            
            visualKeyboard.appendChild(keyEl);
        });
    };
    renderKeyboard();

    // Map Keyboard buttons A-S-D-F-G-H-J-K-L etc
    window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        const keyUpper = e.key.toUpperCase();
        const foundNote = keyboardNotes.find(kn => kn.key === keyUpper);
        if (foundNote) {
            playNote(foundNote.freq);
            const keyEl = visualKeyboard.querySelector(`.key[data-key="${keyUpper}"]`);
            if (keyEl) keyEl.classList.add('pressed');
        }
    });

    window.addEventListener('keyup', (e) => {
        const keyUpper = e.key.toUpperCase();
        const keyEl = visualKeyboard.querySelector(`.key[data-key="${keyUpper}"]`);
        if (keyEl) keyEl.classList.remove('pressed');
    });

    // Synthesizer wave options toggle
    document.querySelectorAll('.wave-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.wave-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            synthParams.waveType = btn.dataset.wave;
        });
    });

    // ----------------------------------------------------------------------
    // 3. Audio Effects & Parameter Sliders mapping
    // ----------------------------------------------------------------------
    // Attack ADSR slider
    sliderAttack.addEventListener('input', (e) => {
        synthParams.attack = e.target.value / 100;
        valAttack.textContent = `${synthParams.attack.toFixed(2)}s`;
    });
    // Release ADSR slider
    sliderRelease.addEventListener('input', (e) => {
        synthParams.release = e.target.value / 100;
        valRelease.textContent = `${synthParams.release.toFixed(2)}s`;
    });
    // Biquad filter slider
    sliderFilter.addEventListener('input', (e) => {
        synthParams.filterFreq = parseInt(e.target.value);
        valFilter.textContent = `${synthParams.filterFreq}Hz`;
        if (biquadFilter) {
            biquadFilter.frequency.setValueAtTime(synthParams.filterFreq, audioCtx.currentTime);
        }
    });
    // Echo delay slider
    sliderDelay.addEventListener('input', (e) => {
        const percentVal = parseInt(e.target.value);
        synthParams.delayFeedbackLevel = percentVal / 100;
        valDelay.textContent = `${percentVal}%`;
        if (delayFeedback) {
            delayFeedback.gain.setValueAtTime(synthParams.delayFeedbackLevel, audioCtx.currentTime);
        }
    });

    // ----------------------------------------------------------------------
    // 4. Drum Synthesizers (Kick, Snare, Hi-hat, Beep)
    // ----------------------------------------------------------------------
    const playKick = (time = 0) => {
        if (!audioCtx) return;
        const now = time || audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.connect(gain);
        gain.connect(audioCtx.destination);

        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(0.01, now + 0.3); // rapid pitch slide

        gain.gain.setValueAtTime(1.2, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

        osc.start(now);
        osc.stop(now + 0.35);
    };

    const playSnare = (time = 0) => {
        if (!audioCtx) return;
        const now = time || audioCtx.currentTime;
        const buffer = getNoiseBuffer();
        if (!buffer) return;

        // Snare is composed of noise + short high oscillator
        const noiseNode = audioCtx.createBufferSource();
        noiseNode.buffer = buffer;

        const noiseFilter = audioCtx.createBiquadFilter();
        noiseFilter.type = 'highpass';
        noiseFilter.frequency.setValueAtTime(1000, now);

        const noiseGain = audioCtx.createGain();
        noiseGain.gain.setValueAtTime(0.7, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

        noiseNode.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(audioCtx.destination);

        noiseNode.start(now);
        noiseNode.stop(now + 0.25);
    };

    const playHihat = (time = 0) => {
        if (!audioCtx) return;
        const now = time || audioCtx.currentTime;
        const buffer = getNoiseBuffer();
        if (!buffer) return;

        const noiseNode = audioCtx.createBufferSource();
        noiseNode.buffer = buffer;

        const noiseFilter = audioCtx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(8000, now); // Metallic high frequency

        const noiseGain = audioCtx.createGain();
        noiseGain.gain.setValueAtTime(0.5, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08); // Extremely short snappy burst

        noiseNode.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(audioCtx.destination);

        noiseNode.start(now);
        noiseNode.stop(now + 0.1);
    };

    const playBeep = (time = 0) => {
        if (!audioCtx) return;
        const now = time || audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.connect(gain);
        gain.connect(biquadFilter); // Connect to main path for delay echoes

        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046.50, now); // High C

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

        osc.start(now);
        osc.stop(now + 0.15);
    };

    const triggerInstrumentByName = (name, time = 0) => {
        switch (name) {
            case 'kick': playKick(time); break;
            case 'snare': playSnare(time); break;
            case 'hihat': playHihat(time); break;
            case 'beep': playBeep(time); break;
        }
    };

    // ----------------------------------------------------------------------
    // 5. 8-Step Beat Sequencer Drum Grid
    // ----------------------------------------------------------------------
    const sequencerGrid = document.getElementById('sequencer-grid');
    const instruments = [
        { id: 'kick', name: '🥁 大鼓 Kick' },
        { id: 'snare', name: '💨 小鼓 Snare' },
        { id: 'hihat', name: '✨ 鈸 Hi-hat' },
        { id: 'beep', name: '🔔 警報 Beep' }
    ];
    
    // Matrix state variables
    // columns = 8 steps. Init empty
    let seqState = {
        kick:  [true, false, false, false, true, false, false, false],
        snare: [false, false, true, false, false, false, true, false],
        hihat: [true, true, true, true, true, true, true, true],
        beep:  [false, false, false, false, false, false, false, true],
        isPlaying: false,
        currentStep: 0,
        bpm: 120,
        timerId: null
    };

    const renderSequencer = () => {
        sequencerGrid.innerHTML = '';
        instruments.forEach(inst => {
            const row = document.createElement('div');
            row.className = 'seq-row';
            
            const label = document.createElement('div');
            label.className = 'seq-row-label';
            label.textContent = inst.name;
            row.appendChild(label);
            
            const stepsWrapper = document.createElement('div');
            stepsWrapper.className = 'seq-steps';
            
            for (let s = 0; s < 8; s++) {
                const cell = document.createElement('div');
                cell.className = `seq-cell ${seqState[inst.id][s] ? 'active' : ''}`;
                cell.dataset.inst = inst.id;
                cell.dataset.step = s;
                
                cell.addEventListener('click', () => {
                    const active = !seqState[inst.id][s];
                    seqState[inst.id][s] = active;
                    cell.classList.toggle('active', active);
                });
                stepsWrapper.appendChild(cell);
            }
            row.appendChild(stepsWrapper);
            sequencerGrid.appendChild(row);
        });
    };
    renderSequencer();

    // Sequencer Clock
    const playSequencerStep = () => {
        if (!seqState.isPlaying) return;
        
        // Dynamic active step visual sweeping columns
        document.querySelectorAll('.seq-cell').forEach(cell => {
            const stepNum = parseInt(cell.dataset.step);
            cell.classList.toggle('playing-step', stepNum === seqState.currentStep);
        });

        // Trigger notes active in current column step
        instruments.forEach(inst => {
            if (seqState[inst.id][seqState.currentStep]) {
                triggerInstrumentByName(inst.id);
                // Also trigger flash of energy in particle system
                bumpParticlesOnDrum(inst.id);
            }
        });

        // Increment clock step
        seqState.currentStep = (seqState.currentStep + 1) % 8;
        
        // Schedule next step
        const stepTimeMs = 60000 / seqState.bpm / 2; // Eighth notes
        seqState.timerId = setTimeout(playSequencerStep, stepTimeMs);
    };

    // Play & Stop button events
    const btnPlaySeq = document.getElementById('btn-seq-play');
    const toggleSequencerPlay = () => {
        userUnlockAudio();
        if (seqState.isPlaying) {
            seqState.isPlaying = false;
            btnPlaySeq.textContent = '▶ 播放節奏';
            btnPlaySeq.className = 'btn btn-primary';
            clearTimeout(seqState.timerId);
            document.querySelectorAll('.seq-cell').forEach(cell => cell.classList.remove('playing-step'));
        } else {
            seqState.isPlaying = true;
            btnPlaySeq.textContent = '⏸ 停止節奏';
            btnPlaySeq.className = 'btn btn-outline';
            seqState.currentStep = 0;
            playSequencerStep();
        }
    };
    btnPlaySeq.addEventListener('click', toggleSequencerPlay);

    // BPM control input
    const sliderBpm = document.getElementById('slider-bpm');
    const valBpm = document.getElementById('val-bpm');
    sliderBpm.addEventListener('input', (e) => {
        seqState.bpm = parseInt(e.target.value);
        valBpm.textContent = seqState.bpm;
    });

    // Clear Sequencer
    document.getElementById('btn-seq-clear').addEventListener('click', () => {
        instruments.forEach(inst => {
            seqState[inst.id] = Array(8).fill(false);
        });
        renderSequencer();
    });

    // ----------------------------------------------------------------------
    // 6. Interactive Physics Particle Sandbox Engine
    // ----------------------------------------------------------------------
    let particleCount = 2000;
    let physicsPreset = 'galaxy';
    let mouseInteraction = 'attract';
    let particles = [];
    
    // Physics Parameters (adjustable by sliders)
    let gravitySpeed = 1.5;
    let particleFriction = 0.90; // higher is stickier / more trails
    
    // Mouse tracker
    const mouse = {
        x: null,
        y: null,
        isPressed: false,
        radius: 180
    };

    // Handle Canvas Resize
    const resizeCanvas = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Track mouse inputs
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    });
    window.addEventListener('mouseleave', () => {
        mouse.x = null;
        mouse.y = null;
    });
    window.addEventListener('mousedown', () => mouse.isPressed = true);
    window.addEventListener('mouseup', () => mouse.isPressed = false);

    // Theme Color Palettes Mapping for Particles
    const themeColors = {
        aurora: ['#10b981', '#0ea5e9', '#34d399', '#06b6d4', '#6366f1'],
        neon: ['#d946ef', '#a855f7', '#6366f1', '#f472b6', '#3b82f6'],
        magma: ['#f97316', '#ef4444', '#f59e0b', '#dc2626', '#b91c1c'],
        digital: ['#00ff66', '#00cc55', '#00ff33', '#119933', '#005522'],
        cyber: ['#f0e600', '#ff007f', '#00ffcc', '#ffffff', '#1e293b']
    };

    const getThemeColors = () => {
        const activeTheme = document.body.className.replace('theme-', '');
        return themeColors[activeTheme] || themeColors.aurora;
    };

    // Dynamic Particle constructor
    class Particle {
        constructor() {
            this.reset();
        }

        reset() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            
            // Spawn orbits center if galaxy
            if (physicsPreset === 'galaxy') {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.random() * 200 + 50;
                this.x = canvas.width / 2 + Math.cos(angle) * dist;
                this.y = canvas.height / 2 + Math.sin(angle) * dist;
            }

            this.vx = (Math.random() - 0.5) * 1.5;
            this.vy = (Math.random() - 0.5) * 1.5;
            
            const palette = getThemeColors();
            this.color = palette[Math.floor(Math.random() * palette.length)];
            
            this.baseSize = Math.random() * 2 + 1;
            this.size = this.baseSize;
            
            this.alpha = Math.random() * 0.5 + 0.5;
            
            // Orbiting angle
            this.angle = Math.random() * Math.PI * 2;
            this.angleSpeed = (Math.random() * 0.02 + 0.005) * (Math.random() > 0.5 ? 1 : -1);
            this.radialDist = Math.random() * 250 + 50;
        }

        update(audioEnergy = 0) {
            // Apply Audio visualizer scale mapping
            this.size = this.baseSize + (audioEnergy * 8);

            // Preset movement behaviours
            if (physicsPreset === 'galaxy') {
                // Circular rotation around center screen
                const cx = canvas.width / 2;
                const cy = canvas.height / 2;
                
                this.angle += this.angleSpeed * (1 + audioEnergy * 3);
                
                const targetX = cx + Math.cos(this.angle) * this.radialDist;
                const targetY = cy + Math.sin(this.angle) * this.radialDist;
                
                // Accelerate towards circular orbit spot
                this.vx += (targetX - this.x) * 0.002 * gravitySpeed;
                this.vy += (targetY - this.y) * 0.002 * gravitySpeed;

            } else if (physicsPreset === 'fountain') {
                // Gravity pulling down, reset when bottom
                this.vy += 0.08 * gravitySpeed;
                
                if (this.y > canvas.height) {
                    this.x = canvas.width / 2 + (Math.random() - 0.5) * 60;
                    this.y = canvas.height - 20;
                    this.vx = (Math.random() - 0.5) * 4;
                    this.vy = -Math.random() * 8 - 4;
                }

            } else if (physicsPreset === 'matrix') {
                // Vertical lines streaming down
                this.vy = (this.baseSize * 1.5) * gravitySpeed;
                this.vx = 0;
                
                if (this.y > canvas.height) {
                    this.y = 0;
                    this.x = Math.random() * canvas.width;
                }

            } else if (physicsPreset === 'blackhole') {
                // Strong gravity towards screen center
                const cx = canvas.width / 2;
                const cy = canvas.height / 2;
                const dx = cx - this.x;
                const dy = cy - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                
                // Acceleration pulls closer
                const force = (200 / dist) * 0.05 * gravitySpeed;
                this.vx += dx / dist * force;
                this.vy += dy / dist * force;

                // Reset when too close to singularity
                if (dist < 15) {
                    this.reset();
                }
            } else {
                // 'chaos' preset: floats freely with slow random acceleration ticks
                this.vx += (Math.random() - 0.5) * 0.2;
                this.vy += (Math.random() - 0.5) * 0.2;
                
                // Bound bounce
                if (this.x < 0 || this.x > canvas.width) this.vx *= -1;
                if (this.y < 0 || this.y > canvas.height) this.vy *= -1;
            }

            // Mouse Interactive Forces
            if (mouse.x !== null) {
                const dx = mouse.x - this.x;
                const dy = mouse.y - this.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                
                if (dist < mouse.radius) {
                    const ratio = (mouse.radius - dist) / mouse.radius; // stronger closer
                    
                    if (mouseInteraction === 'attract') {
                        // pull to mouse
                        const force = ratio * 0.12 * gravitySpeed;
                        this.vx += dx / dist * force;
                        this.vy += dy / dist * force;
                    } else if (mouseInteraction === 'repel') {
                        // push away
                        const force = ratio * 0.25 * gravitySpeed;
                        this.vx -= dx / dist * force;
                        this.vy -= dy / dist * force;
                    } else if (mouseInteraction === 'vortex') {
                        // circular swirl around mouse cursor
                        const force = ratio * 0.08 * gravitySpeed;
                        // tangent vector (-dy, dx)
                        this.vx += -dy / dist * force;
                        this.vy += dx / dist * force;
                    }
                }
            }

            // Apply friction drag
            this.vx *= particleFriction;
            this.vy *= particleFriction;

            // Move
            this.x += this.vx;
            this.y += this.vy;
            
            // Screen boundaries wrap for generic cases
            if (this.x < -20) this.x = canvas.width + 20;
            if (this.x > canvas.width + 20) this.x = -20;
            if (this.y < -20) this.y = canvas.height + 20;
            if (this.y > canvas.height + 20) this.y = -20;
        }

        draw() {
            ctx.fillStyle = this.color;
            ctx.globalAlpha = this.alpha;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Initialize Particles list
    const setupParticles = () => {
        particles = [];
        for (let i = 0; i < particleCount; i++) {
            particles.push(new Particle());
        }
    };
    setupParticles();

    // Trigger visual blast when drum notes fire
    const bumpParticlesOnDrum = (instId) => {
        let force = 4;
        if (instId === 'kick') force = 12;
        if (instId === 'snare') force = 8;
        
        particles.forEach(p => {
            // Apply randomized velocity blast to elements
            p.vx += (Math.random() - 0.5) * force;
            p.vy += (Math.random() - 0.5) * force;
        });
    };

    // ----------------------------------------------------------------------
    // 7. Dynamic Animation Loops & Audio Visualizer integration
    // ----------------------------------------------------------------------
    let lastTime = performance.now();
    let frameCount = 0;
    let fps = 60;

    const animate = (currentTime) => {
        requestAnimationFrame(animate);

        // Frame calculations (FPS counter)
        frameCount++;
        if (currentTime - lastTime >= 1000) {
            fps = frameCount;
            statFps.textContent = fps;
            frameCount = 0;
            lastTime = currentTime;
        }

        // Draw Trails Background (using transparency opacity based on friction slider)
        // High trail = low opacity fill over canvas
        const trailOpacity = (1 - particleFriction) * 1.5;
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.35, Math.max(0.04, trailOpacity))})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Read Analyser frequency byte values
        let averageAudioEnergy = 0;
        if (analyser && analyserBuffer) {
            analyser.getByteFrequencyData(analyserBuffer);
            let sum = 0;
            for (let i = 0; i < analyserBuffer.length; i++) {
                sum += analyserBuffer[i];
            }
            averageAudioEnergy = sum / analyserBuffer.length / 255; // 0.0 to 1.0 range
        }
        
        // Show resonance strength percentage
        statResonance.textContent = `${Math.floor(averageAudioEnergy * 100)}%`;

        // Update and draw particles
        ctx.globalCompositeOperation = 'screen'; // neon color additive mixing
        particles.forEach(p => {
            p.update(averageAudioEnergy);
            p.draw();
        });
        ctx.globalCompositeOperation = 'source-over';
    };

    // Start rendering frame loop
    requestAnimationFrame(animate);

    // ----------------------------------------------------------------------
    // 8. Control Elements Interaction & Settings Event Mapping
    // ----------------------------------------------------------------------
    // Particle count slider
    sliderCount.addEventListener('change', (e) => {
        particleCount = parseInt(e.target.value);
        valCount.textContent = particleCount;
        setupParticles();
    });
    sliderCount.addEventListener('input', (e) => {
        valCount.textContent = e.target.value;
    });

    // Speed / Gravity slider
    sliderSpeed.addEventListener('input', (e) => {
        gravitySpeed = e.target.value / 10;
        valSpeed.textContent = gravitySpeed.toFixed(1);
    });

    // Trail slider (mapping to friction)
    sliderTrail.addEventListener('input', (e) => {
        const pct = parseInt(e.target.value);
        particleFriction = pct / 100;
        valTrail.textContent = `${pct}%`;
    });

    // Preset selector changes
    selPreset.addEventListener('change', (e) => {
        physicsPreset = e.target.value;
        setupParticles(); // reload setup
    });

    // Mouse action buttons interaction
    interactionModes.forEach(btn => {
        btn.addEventListener('click', () => {
            interactionModes.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            mouseInteraction = btn.dataset.mode;
        });
    });

    // Atmosphere Themes Switcher Buttons
    document.querySelectorAll('.theme-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const targetTheme = btn.dataset.theme;
            document.body.className = `theme-${targetTheme}`;
            
            // Shift particle colors instantly to fit theme color palette
            particles.forEach(p => {
                const palette = getThemeColors();
                p.color = palette[Math.floor(Math.random() * palette.length)];
            });
        });
    });
});
