function setup(G) {
    const { THREE, scene, camera, car, shootables, player } = G;
    let hp = 100, wait = 0, cool = 0;
    const saved = new Map(), burnt = new THREE.MeshStandardMaterial({ color: 0x0c0b0b, metalness: .7, roughness: .9 });
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const c = dot.getContext('2d'), grad = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, '#ffff');
    grad.addColorStop(1, '#fff0');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(dot), puffs = [];
    function puff(pos, color, size, life, fire) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false,
            blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending }));
        s.position.copy(pos);
        s.scale.setScalar(size);
        scene.add(s);
        puffs.push({ s, life, max: life });
    }
    function hurt(n) {
        if (window.HOOKS.wrecked)
            return;
        hp -= n;
        if (hp > 0)
            return;
        hp = 0;
        window.HOOKS.wrecked = true;
        wait = 15;
        window.boom?.();
        for (let i = 0; i < 45; i++) {
            const p = car.group.position.clone().add(new THREE.Vector3((Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4));
            puff(p, i % 2 ? 0xff7a18 : 0xffc23a, 1.5 + Math.random() * 2.5, .5 + Math.random(), true);
        }
        car.chassis.wakeUp();
        car.chassis.velocity.set(0, 9, 0);
        car.chassis.angularVelocity.set(2, 1, 1.5);
        car.group.traverse((o) => { if (o.isMesh) {
            saved.set(o, o.material);
            o.material = burnt;
        } });
        if (G.driving()) {
            G.damage(60);
            car.speed = 0;
            G.toggleCar();
        }
    }
    car.chassis.addEventListener('collide', (e) => {
        const hit = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (hit > 8 && cool <= 0) {
            cool = .5;
            hurt((hit - 7) * 3);
        }
    });
    const ray = new THREE.Raycaster(), mid = new THREE.Vector2(), previous = window.HOOKS.shot;
    window.HOOKS.shot = () => {
        previous?.();
        ray.setFromCamera(mid, camera);
        let o = ray.intersectObjects(shootables, true)[0]?.object;
        while (o && o !== car.group)
            o = o.parent;
        if (o)
            hurt(7);
    };
    // V: taksi → makam sedanı → dolmuş
    const paint = new THREE.MeshPhysicalMaterial({ color: 0xffc400, roughness: .3, metalness: .4, clearcoat: 1 });
    const signs = [];
    car.group.traverse((o) => {
        if (!o.isMesh)
            return;
        if (o.material.color?.getHex() === 0xffc400)
            o.material = paint;
        else if (o.material.map)
            signs.push(o);
    });
    const roof = new THREE.Group();
    car.group.add(roof);
    const slab = (w, h, d, color, y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: .4, metalness: .3 }));
        m.position.set(0, y, -.55);
        m.castShadow = true;
        roof.add(m);
    };
    slab(1.8, .55, 2.7, 0xf2f2ee, 1.75);
    slab(1.83, .12, 2.72, 0x1456c4, 1.62);
    slab(1.82, .2, 2.4, 0x1c2638, 1.85);
    const types = [
        { color: 0xffc400, power: 1, top: 55, grip: 1, spring: 30 },
        { color: 0x08080a, power: 1.3, top: 68, grip: 1.15, spring: 42 },
        { color: 0xf2f2ee, power: .7, top: 36, grip: .8, spring: 22 }
    ];
    let kind = 0;
    function choose(i) {
        const t = types[kind = i];
        window.HOOKS.car = t;
        paint.color.setHex(t.color);
        roof.visible = i === 2;
        signs.forEach(s => s.visible = i === 0);
        car.vehicle.wheelInfos.forEach((w) => w.suspensionStiffness = t.spring);
    }
    choose(0);
    addEventListener('keydown', e => {
        if (e.code === 'KeyV' && !e.repeat && !window.HOOKS.wrecked && Math.abs(car.speed) < 3)
            choose((kind + 1) % 3);
    });
    let last = performance.now(), emit = 0;
    requestAnimationFrame(function tick(now) {
        requestAnimationFrame(tick);
        const dt = Math.min((now - last) / 1000, .05) * (window.HOOKS.timeScale ?? 1);
        last = now;
        cool -= dt;
        emit -= dt;
        const hood = new THREE.Vector3(0, .6, 1.5).applyQuaternion(car.group.quaternion).add(car.group.position);
        if (emit <= 0 && hp < 50) {
            emit = .09;
            puff(hood, 0x3a3a3e, 1, 1.6);
            if (hp < 20)
                puff(hood, 0xff6a10, .8, .5, true);
        }
        for (let i = puffs.length - 1; i >= 0; i--) {
            const p = puffs[i];
            p.life -= dt;
            p.s.position.y += dt * 1.4;
            p.s.scale.addScalar(dt);
            p.s.material.opacity = Math.max(0, p.life / p.max) * .85;
            if (p.life <= 0) {
                scene.remove(p.s);
                p.s.material.dispose();
                puffs.splice(i, 1);
            }
        }
        if (window.HOOKS.wrecked && (wait -= dt) <= 0) { // enkaz 15 sn sonra onarılır
            saved.forEach((m, o) => o.material = m);
            saved.clear();
            hp = 100;
            window.HOOKS.wrecked = false;
        }
    });
}
window.GAME ? setup(window.GAME) : addEventListener('gta-ready', () => setup(window.GAME), { once: true });
export {};
