function setup({ THREE, camera, player, car, shootables }) {
    const cross = document.getElementById('crosshair');
    const ray = new THREE.Raycaster(), mid = new THREE.Vector2();
    let shake = 0, life = player.health + player.armor, speed = 0, timer = 0;
    const previous = window.HOOKS.shot;
    window.HOOKS.shot = () => {
        ray.setFromCamera(mid, camera);
        let o = ray.intersectObjects(shootables, true)[0]?.object ?? null;
        while (o && !o.userData.npc && o !== car.group)
            o = o.parent;
        if (o) {
            cross.classList.add('hit');
            clearTimeout(timer);
            timer = window.setTimeout(() => cross.classList.remove('hit'), 120);
        }
        shake = Math.max(shake, .035);
        previous?.();
    };
    window.HOOKS.camera = (dt) => {
        const now = player.health + player.armor;
        if (now < life || Math.abs(speed) - Math.abs(car.speed) > 6)
            shake = .18;
        life = now;
        speed = car.speed;
        camera.position.x += (Math.random() - .5) * shake;
        camera.position.y += (Math.random() - .5) * shake;
        shake *= Math.exp(-9 * dt);
    };
    const stack = () => {
        requestAnimationFrame(stack);
        const placed = [];
        document.querySelectorAll('.bubble:not(.hidden)').forEach(el => {
            let box = el.getBoundingClientRect();
            for (const other of placed) {
                if (box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top) {
                    el.style.top = `${parseFloat(el.style.top) - (box.bottom - other.top) - 6}px`;
                    box = el.getBoundingClientRect();
                }
            }
            placed.push(box);
        });
    };
    requestAnimationFrame(stack);
}
if (window.GAME)
    setup(window.GAME);
else
    addEventListener('gta-ready', () => setup(window.GAME), { once: true });
export {};
