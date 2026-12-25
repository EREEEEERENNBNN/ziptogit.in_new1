// 'İST 5' açılış yöneticisi (oyun döngüsü kökteki main.js'te)
const intro = document.createElement('div');
intro.id = 'intro';
intro.innerHTML = '<h1>İST 5</h1><p></p><div class="track"><i></i></div>';
document.body.append(intro);
const text = intro.querySelector('p'), bar = intro.querySelector('i');
const steps = ['Boğaz Köprüsü inşa ediliyor...', 'Mahalle sakinleri uyanıyor...', 'Simitler fırından çıkıyor...'];
let pct = 0;
const timer = setInterval(() => {
    pct = Math.min(pct + 2, window.GAME ? 100 : 90); // oyun hazır olmadan %100 olmaz
    bar.style.width = pct + '%';
    text.textContent = steps[Math.min(2, Math.floor(pct / 34))] + ' %' + pct;
    if (pct < 100)
        return;
    clearInterval(timer);
    const go = document.createElement('button');
    go.textContent = "İSTANBUL'A GİR";
    go.onclick = () => { intro.remove(); document.getElementById('start').click(); };
    intro.querySelector('.track').replaceWith(go);
}, 60);
// Boğaz'a düşme: sahilde yeniden başlat
function sea({ human, car, driving, place }) {
    const EDGE = 198, warn = document.createElement('div');
    warn.id = 'splash';
    warn.className = 'hidden';
    warn.textContent = "BOĞAZ SULARINA DÜŞTÜN";
    document.body.append(warn);
    const wet = (p) => p.z > EDGE + .6 && (Math.abs(p.x - 16) > 3 || p.z > EDGE + 10);
    setInterval(() => {
        const inCar = driving();
        if (inCar ? car.group.position.z <= EDGE + 2 : !wet(human.root.position))
            return;
        if (inCar) {
            car.chassis.position.set(38, 1.5, EDGE - 12);
            car.chassis.quaternion.set(0, 1, 0, 0);
            car.chassis.velocity.set(0, 0, 0);
            car.chassis.angularVelocity.set(0, 0, 0);
        }
        else
            place(16, EDGE - 6, Math.PI);
        warn.classList.remove('hidden');
        setTimeout(() => warn.classList.add('hidden'), 2500);
    }, 100);
}
window.GAME ? sea(window.GAME) : addEventListener('gta-ready', () => sea(window.GAME), { once: true });
export {};
