const LINES = {
    teyze: ['Evladım yavaş yürü araba çarpacak!', 'Oğlum buralar eskiden hep dutluktu...', 'Pazardan geliyorum her şey ateş pahası!'],
    dede: ['Gençlik nereye gidiyor evlat?', 'Boğaz havası gibisi yok.', 'Saat kaç oldu delikanlı?'],
    cete: ['Kime baktın birader hayırdır?', 'Burası bizim mahalle koçum, ikile!', 'Yanlış sokaktasın bilader!'],
    genc: ['Metrobüs yine tıklım tıklımdı ya...', 'Bi filtre kahve içmeden kendime gelemiyorum.', 'Araba fena yanıyor abi!']
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function setup(G) {
    const { THREE, scene, camera, player, shootables } = G;
    const mats = {};
    const M = (c) => mats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: .75 });
    const add = (p, geo, c, x = 0, y = 0, z = 0) => {
        const m = new THREE.Mesh(geo, M(c));
        m.position.set(x, y, z);
        m.castShadow = true;
        p.add(m);
        return m;
    };
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 8);
    const ball = (r, t = Math.PI) => new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, t);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    function make(type) {
        const g = new THREE.Group(), leather = Math.random() < .5;
        const top = { teyze: pick([0x6b4e71, 0x3f6b5c, 0x8a3b4b]), dede: 0x6d6353, cete: 0x151518, genc: pick([0x2e6fb0, 0xd1603d, 0x4a4f5c, 0xe0c15a]) }[type];
        const skin = pick([0xe8b48f, 0xc98f6b, 0xf0c4a0]);
        add(g, cap(.23, .45), top, 0, 1.18);
        add(g, cap(.07, .08), skin, 0, 1.6);
        add(g, ball(.17), skin, 0, 1.77);
        const limb = (x, y, r, l, c) => {
            const p = new THREE.Group();
            p.position.set(x, y, 0);
            g.add(p);
            add(p, cap(r, l / 2 - r), c, 0, -l / 4);
            const low = p.userData.low = new THREE.Group();
            low.position.y = -l / 2;
            p.add(low);
            add(low, cap(r * .85, l / 2 - r), c, 0, -l / 4);
            return p;
        };
        const legs = [-.12, .12].map(x => limb(x, .88, .09, .68, type === 'cete' ? 0x111114 : 0x2b3040));
        const arms = [-.31, .31].map(x => limb(x, 1.45, .065, .52, top));
        const hand = (i) => arms[i].userData.low;
        if (type === 'teyze') {
            add(g, ball(.19, 1.7), pick([0xc9495a, 0x4a7a9c, 0x9b9b9b]), 0, 1.79, -.02);
            add(g, new THREE.CylinderGeometry(.22, .34, .65, 12), top, 0, .75);
            add(hand(1), box(.24, .28, .14), pick([0x39a857, 0xe56b2f, 0xd94f8a]), 0, -0.49);
        }
        else if (type === 'dede') {
            add(g, ball(.19, 1.2), 0x3d3a35, 0, 1.83);
            add(g, box(.18, .03, .14), 0x3d3a35, 0, 1.88, .17);
            add(g, box(.13, .035, .04), 0xdddddd, 0, 1.72, .16);
            add(hand(1), box(.04, .85, .04), 0x5a3d2b, 0, -0.69, .08);
        }
        else if (type === 'cete') {
            add(g, box(.26, .05, .03), 0x050505, 0, 1.8, .16);
            if (!leather)
                for (const p of [...arms, ...legs])
                    add(p, box(.025, .28, .18), 0xf5f5f5, p.position.x > 0 ? .09 : -.09, -.16);
            g.userData.gun = add(hand(1), box(.07, .08, .3), 0x222228, 0, -0.42, .12);
            g.userData.gun.visible = false;
        }
        else {
            add(g, ball(.18, 1.5), 0x2a1c14, 0, 1.8, -.02);
            add(g, box(.34, .45, .2), 0x34405e, 0, 1.22, -.3);
            add(hand(1), new THREE.CylinderGeometry(.06, .045, .15, 10), 0xc9a06a, 0, -0.44, .08);
        }
        return { g, arms, legs };
    }
    const npcs = [], cash = [];
    const centre = (i) => -152 + i * 76;
    const ring = (t, r) => {
        const s = ((t % 4) + 4) % 4, f = (s % 1) * 2 - 1;
        return [[f * r, -r], [r, f * r], [-f * r, r], [-r, -f * r]][Math.floor(s)];
    };
    for (let i = 0; i < 40; i++) {
        const type = i < 8 ? 'cete' : ['teyze', 'dede', 'genc', 'genc'][i % 4];
        const n = make(type), gi = Math.floor(i / 4);
        Object.assign(n, { type, bx: centre(i < 8 ? 2 + gi : 1 + i % 3), bz: centre(i < 8 ? 3 - gi * 2 : 1 + Math.floor(i / 3) % 3),
            t: Math.random() * 4, speed: { teyze: .6, dede: .5, genc: 1.5, cete: 0 }[type], scared: 0, dead: 0, cool: 1, line: '', talk: 0 });
        if (type === 'cete') {
            const a = i % 4 * Math.PI / 2;
            n.g.position.set(n.bx + 28 + Math.cos(a), .16, n.bz + 28 + Math.sin(a));
            n.g.rotation.y = -a - Math.PI / 2;
        }
        n.baseY = .16;
        if (type === 'dede' && i < 25) { // sahil bankında oturan dede
            n.sit = true;
            n.baseY = -.33;
            const x = -46 + (i - 9) * 6, z = 193;
            n.g.position.set(x, n.baseY, z);
            add(scene, box(1.8, .1, .55), 0x8a5a36, x, .42, z);
            add(scene, box(1.8, .55, .08), 0x8a5a36, x, .8, z - .3);
        }
        if (type === 'cete') {
            n.crate = add(scene, box(.9, .9, .5), 0x7a5230, 0, -20, 0);
            shootables.push(n.crate);
        }
        n.el = document.createElement('div');
        n.el.className = 'bubble hidden';
        document.body.append(n.el);
        n.g.userData.npc = n;
        scene.add(n.g);
        shootables.push(n.g);
        npcs.push(n);
    }
    const ray = new THREE.Raycaster(), v = new THREE.Vector3(), centreScreen = new THREE.Vector2();
    const owner = (o) => { while (o && !o.userData.npc)
        o = o.parent; return o?.userData.npc; };
    const panic = () => npcs.forEach(n => {
        if (n.g.position.distanceTo(G.human.root.position) < 30)
            n.scared = 6;
    });
    window.HOOKS.shot = () => {
        panic();
        ray.setFromCamera(centreScreen, camera);
        const hit = ray.intersectObjects(shootables, true)[0], n = hit && owner(hit.object);
        if (!n || n.dead)
            return;
        n.dead = 30;
        if (n.crate)
            n.crate.position.y = -20;
        n.g.rotation.x = -Math.PI / 2;
        n.g.position.y = .4;
        n.el.classList.add('hidden');
        const note = add(scene, box(.45, .04, .22), 0x58b368, n.g.position.x + .6, .22, n.g.position.z);
        note.userData.value = 20 + Math.floor(Math.random() * 9) * 10;
        cash.push(note);
    };
    let last = performance.now();
    function tick(now) {
        requestAnimationFrame(tick);
        const dt = Math.min((now - last) / 1000, .05) * (window.HOOKS.timeScale ?? 1);
        last = now;
        const me = G.human.root.getWorldPosition(new THREE.Vector3()), armed = G.armed();
        if (armed)
            panic();
        let bubbles = 0;
        for (const n of npcs) {
            const p = n.g.position;
            if (n.dead) {
                n.dead = Math.max(0, n.dead - dt);
                if (!n.dead) {
                    n.g.rotation.x = 0;
                    p.y = n.baseY;
                    n.scared = 0;
                }
                continue;
            }
            n.scared = Math.max(0, n.scared - dt);
            const dist = p.distanceTo(me), fight = n.type === 'cete' && n.scared > 0;
            let swing = 0;
            if (n.sit) {
            }
            else if (n.type !== 'cete') {
                const speed = n.scared ? 4 : n.speed;
                n.t += speed * dt / 57;
                const [x, z] = ring(n.t, 28.6), dx = n.bx + x - p.x, dz = n.bz + z - p.z;
                if (dx * dx + dz * dz > 1e-6)
                    n.g.rotation.y = Math.atan2(dx, dz);
                p.set(n.bx + x, .16, n.bz + z);
                swing = Math.sin(now / 1000 * speed * 5) * Math.min(.8, speed * .4);
            }
            else if (fight) {
                n.g.rotation.y = Math.atan2(me.x - p.x, me.z - p.z);
                n.cool -= dt;
                if (n.cool <= 0 && dist < 25) {
                    n.cool = 1.2 + Math.random();
                    const from = p.clone().setY(1.5), dir = me.clone().setY(1.3).sub(from);
                    ray.set(from, dir.clone().normalize());
                    ray.far = dir.length();
                    const blocked = ray.intersectObjects(shootables, true).some((h) => !owner(h.object) && !npcs.some(m => m.crate === h.object));
                    ray.far = Infinity;
                    if (!blocked) {
                        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, from.clone().add(dir)]), new THREE.LineBasicMaterial({ color: 0xffd27a }));
                        scene.add(line);
                        setTimeout(() => { scene.remove(line); line.geometry.dispose(); line.material.dispose(); }, 80);
                        if (Math.random() < .6 && player.health > 0)
                            G.damage(6);
                    }
                }
            }
            else
                n.g.rotation.y += Math.sin(now / 900 + n.t * 9) * dt * .5;
            n.legs.forEach((l, i) => l.rotation.x = i ? -swing : swing);
            const crouch = fight && n.cool > .35; // ateş etmeden önce doğrulur
            n.legs.forEach((l, i) => {
                l.userData.low.rotation.x = n.sit ? 1.5 : crouch ? 1.9 : Math.max(0, i ? swing : -swing) * 1.2;
                if (n.sit)
                    l.rotation.x = -1.5;
                else if (crouch)
                    l.rotation.x = -1;
            });
            n.arms.forEach(a => a.userData.low.rotation.x = fight ? 0 : n.scared ? -.5 : -.25);
            if (n.crate) {
                p.y = crouch ? -.15 : .16;
                if (fight) {
                    n.crate.position.set(p.x + Math.sin(n.g.rotation.y) * .8, .6, p.z + Math.cos(n.g.rotation.y) * .8);
                    n.crate.rotation.y = n.g.rotation.y;
                }
                else
                    n.crate.position.y = -20;
            }
            n.arms.forEach((a, i) => a.rotation.x = fight ? (i ? -1.55 : 0) : n.scared ? -2.9 : i ? swing : -swing);
            if (n.g.userData.gun)
                n.g.userData.gun.visible = fight;
            v.copy(p).setY(n.sit ? 1.75 : 2.25).project(camera);
            const show = dist < 4 && bubbles < 3 && v.z < 1;
            if (show) {
                bubbles++;
                if (n.el.classList.contains('hidden'))
                    n.el.textContent = pick(LINES[n.type]);
                n.el.style.left = (v.x + 1) / 2 * innerWidth + 'px';
                n.el.style.top = (1 - v.y) / 2 * innerHeight + 'px';
            }
            n.el.classList.toggle('hidden', !show);
        }
        for (let i = cash.length - 1; i >= 0; i--) {
            const c = cash[i];
            c.rotation.y += dt * 2;
            if (c.position.distanceTo(me) < 1.3) {
                player.money += c.userData.value;
                scene.remove(c);
                cash.splice(i, 1);
            }
        }
    }
    requestAnimationFrame(tick);
}
window.GAME ? setup(window.GAME) : addEventListener('gta-ready', () => setup(window.GAME), { once: true });
export {};
