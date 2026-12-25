// Patlama sesi ve Boğaz/şehir uğultusu (mevcut motor, silah ve drift sesleri main.js'te)
let ctx, noise;
function play(freq, peak, dur, loop = false) {
    const ctx0 = ctx;
    const s = ctx0.createBufferSource(), f = ctx0.createBiquadFilter(), g = ctx0.createGain(), t = ctx0.currentTime;
    s.buffer = noise;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(peak, t);
    if (!loop)
        g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f).connect(g).connect(ctx0.destination);
    s.start();
    if (!loop)
        s.stop(t + dur);
    return g;
}
let hum, muted = false;
function init() {
    if (ctx)
        return;
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++)
        d[i] = Math.random() * 2 - 1;
    hum = play(220, .04, 0, true);
}
addEventListener('pointerdown', init);
addEventListener('keydown', e => {
    if (e.code !== 'KeyM')
        return;
    muted = !muted;
    if (hum)
        hum.gain.value = muted ? 0 : .04;
});
window.boom = () => { if (ctx && !muted) {
    play(500, .9, 1.6);
    play(2500, .4, .25);
} };
export {};
