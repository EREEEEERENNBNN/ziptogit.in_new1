"use strict";
/* GTA İstanbul prototipi — Three.js r160 + cannon-es 0.20
 * Bölümler: 1) Yardımcılar 2) Dokular 3) Sahne 4) Şehir 4B) İstanbul detayları 5) Karakter 6) Araç
 *           6B) Ses 6C) Silah ve efektler 7) Kontroller 8) Döngü */
(async () => {
    'use strict';
    const statusEl = document.getElementById('status');
    let THREE, CANNON;
    try {
        [THREE, CANNON] = await Promise.all([
            import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'),
            import('https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js')
        ]);
    }
    catch (e) {
        statusEl.textContent = 'Kütüphaneler yüklenemedi. İnternet bağlantını kontrol et.';
        throw e;
    }
    /* ───────────── 1) YARDIMCILAR ───────────── */
    let seed = 1453;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const range = (a, b) => a + rnd() * (b - a);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const clamp = THREE.MathUtils.clamp;
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const dampAngle = (a, b, k, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
    const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const ROAD = 16, BLOCK = 60, PITCH = ROAD + BLOCK, N = 5, HALF = N * PITCH / 2, CURB = 0.16;
    const roadAt = (i) => -HALF + i * PITCH;
    /* ───────────── 2) PROSEDÜREL CANVAS DOKULARI ───────────── */
    function canvasTex(w, h, draw, repeat = true) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        if (repeat)
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
        return t;
    }
    function speckle(g, w, h, n, colors, size = 2) {
        for (let i = 0; i < n; i++) {
            g.fillStyle = pick(colors);
            g.fillRect(rnd() * w, rnd() * h, size, size);
        }
    }
    const asphaltBase = (g, w, h) => {
        g.fillStyle = '#34343c';
        g.fillRect(0, 0, w, h);
        speckle(g, w, h, w * h / 60, ['#2b2b32', '#42424a', '#3a3a42', '#505058']);
    };
    // Yol dokusu: 16 m genişlik x 15 m uzunluk
    const roadTex = canvasTex(512, 480, (g, w, h) => {
        asphaltBase(g, w, h);
        g.fillStyle = '#d9d6c8';
        g.fillRect(14, 0, 6, h);
        g.fillRect(w - 20, 0, 6, h);
        g.fillStyle = '#e8b634';
        g.fillRect(w / 2 - 9, 0, 6, h);
        g.fillRect(w / 2 + 3, 0, 6, h);
        g.fillStyle = '#d9d6c8';
        for (const x of [w * .27, w * .73])
            g.fillRect(x - 3, 40, 6, 190);
    });
    roadTex.repeat.set(1, BLOCK / 15);
    const asphaltTex = canvasTex(256, 256, asphaltBase);
    const crossTex = canvasTex(512, 128, (g, w, h) => {
        g.fillStyle = '#e6e2d4';
        for (let x = 24; x < w - 20; x += 46)
            g.fillRect(x, 8, 26, h - 16);
        g.globalCompositeOperation = 'destination-out';
        speckle(g, w, h, 1400, ['#0007'], 3);
    }, false);
    const pavingTex = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#6d625d';
        g.fillRect(0, 0, w, h);
        for (let y = 0; y < 8; y++)
            for (let x = -1; x < 8; x++) {
                g.fillStyle = pick(['#9a8c82', '#8f8179', '#a39489', '#887a74']);
                g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 32 + 1, 30, 30);
            }
        speckle(g, w, h, 900, ['#0002', '#fff1']);
    });
    pavingTex.repeat.set(BLOCK / 4, BLOCK / 4);
    // Cephe: renk dokusu + ışıklı pencereler için emissive doku (8 sütun x 8 kat)
    function facade(wall, glass, style) {
        const lit = [];
        for (let i = 0; i < 64; i++)
            lit.push(rnd() < (style === 'old' ? .35 : .42) ? pick(['#ffd27a', '#ffe9b8', '#ffb65c', '#bfe0ff']) : null);
        const win = (g, i, x, y) => {
            const px = x * 64, py = y * 64;
            return style === 'glass' ? [px + 3, py + 8, 58, 50] : style === 'old' ? [px + 18, py + 12, 28, 42] : [px + 10, py + 14, 44, 36];
        };
        const map = canvasTex(512, 512, (g, w, h) => {
            g.fillStyle = wall;
            g.fillRect(0, 0, w, h);
            speckle(g, w, h, 2500, ['#0001', '#fff1'], 3);
            for (let y = 0; y < 8; y++) {
                g.fillStyle = '#0004';
                g.fillRect(0, y * 64, w, 4);
                for (let x = 0; x < 8; x++) {
                    const [a, b, c, d] = win(g, y * 8 + x, x, y);
                    if (style === 'old') {
                        g.fillStyle = '#efe4d2';
                        g.fillRect(a - 4, b - 5, c + 8, d + 10);
                    }
                    const gr = g.createLinearGradient(a, b, a + c, b + d);
                    gr.addColorStop(0, glass);
                    gr.addColorStop(.5, '#4a5578');
                    gr.addColorStop(1, '#171b2c');
                    g.fillStyle = lit[y * 8 + x] || gr;
                    g.fillRect(a, b, c, d);
                    g.fillStyle = '#0007';
                    g.fillRect(a + c / 2 - 1, b, 2, d);
                    if (style === 'old')
                        g.fillRect(a, b + 14, c, 2);
                }
            }
        });
        const emissive = canvasTex(512, 512, (g, w, h) => {
            g.fillStyle = '#000';
            g.fillRect(0, 0, w, h);
            for (let y = 0; y < 8; y++)
                for (let x = 0; x < 8; x++)
                    if (lit[y * 8 + x]) {
                        const [a, b, c, d] = win(g, 0, x, y);
                        g.fillStyle = lit[y * 8 + x];
                        g.fillRect(a, b, c, d);
                        g.fillStyle = '#0008';
                        g.fillRect(a + c / 2 - 1, b, 2, d);
                    }
        });
        return new THREE.MeshStandardMaterial({
            map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: .85,
            roughness: style === 'glass' ? .25 : .85, metalness: style === 'glass' ? .45 : .05
        });
    }
    const glowTex = canvasTex(128, 128, (g) => {
        const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(.25, 'rgba(255,210,140,.6)');
        gr.addColorStop(1, 'rgba(255,160,60,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
    }, false);
    /* ───────────── 3) SAHNE, IŞIK, GÖKYÜZÜ, FİZİK ───────────── */
    const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x8a5567, 90, 800);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .35, 2000);
    addEventListener('resize', () => {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(innerWidth, innerHeight);
    });
    const sunDir = V3(-.55, .28, .79).normalize();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { sun: { value: sunDir } },
        vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform vec3 sun; varying vec3 d;
    void main(){ float h=max(d.y,0.);
      vec3 c=mix(vec3(1.,.45,.22), vec3(.55,.22,.38), smoothstep(0.,.18,h));
      c=mix(c, vec3(.07,.08,.22), smoothstep(.15,.65,h));
      float s=max(dot(normalize(d),sun),0.);
      c+=vec3(1.,.6,.25)*pow(s,12.)*.45 + vec3(1.,.9,.7)*smoothstep(.9993,.9996,s)*2.;
      gl_FragColor=vec4(c,1.); }`
    }));
    scene.add(sky);
    { // Araba boyasındaki yansımalar için gökyüzünden ortam haritası
        const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
        s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), sky.material));
        scene.environment = pm.fromScene(s, 0, .1, 100).texture;
        pm.dispose();
    }
    scene.add(new THREE.HemisphereLight(0x9a8cff, 0x5a3a2a, 1.0));
    const sun = new THREE.DirectionalLight(0xffa766, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 320 });
    sun.shadow.bias = -.0004;
    sun.shadow.normalBias = .03;
    scene.add(sun, sun.target);
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = .25;
    world.defaultContactMaterial.restitution = .1;
    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(ground);
    const solids = []; // yaya ve kamera çarpışması için kutular
    function solid(x, z, w, d, h) {
        const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
        b.position.set(x, h / 2, z);
        world.addBody(b);
        solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
    }
    function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = shadow;
        m.receiveShadow = true;
        parent.add(m);
        return m;
    }
    const std = (color, roughness = .8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    /* ───────────── 4) ŞEHİR ───────────── */
    function flat(w, d, mat, x, y, z, ry = 0) {
        const m = mesh(new THREE.PlaneGeometry(w, d), mat, x, y, z, scene, false);
        m.rotation.set(-Math.PI / 2, 0, ry);
        return m;
    }
    flat(HALF * 2 + 80, HALF * 2 + ROAD, std(0x2a2830, 1), 0, -.02, 0);
    flat(1500, 700, std(0x231d2c, 1), 0, -.12, HALF + ROAD / 2 - 350); // ufuk siluetlerinin altındaki uzak zemin
    const roadMat = std(0xffffff, .75, .05, { map: roadTex });
    const interMat = std(0xffffff, .75, .05, { map: asphaltTex });
    const crossMat = std(0xffffff, .7, 0, { map: crossTex, transparent: true, depthWrite: false });
    for (let i = 0; i <= N; i++) {
        for (let j = 0; j < N; j++) {
            const mid = roadAt(j) + PITCH / 2, r = roadAt(i);
            flat(ROAD, BLOCK, roadMat, r, 0, mid); // kuzey-güney
            flat(ROAD, BLOCK, roadMat, mid, 0, r, Math.PI / 2); // doğu-batı
            for (const s of [-1, 1]) {
                flat(ROAD - 1, 3.4, crossMat, r, .012, mid + s * (BLOCK / 2 - 2.2));
                flat(ROAD - 1, 3.4, crossMat, mid + s * (BLOCK / 2 - 2.2), .012, r, Math.PI / 2);
            }
        }
        for (let j = 0; j <= N; j++)
            flat(ROAD, ROAD, interMat, roadAt(i), .002, roadAt(j));
    }
    const facades = [
        facade('#2f3b52', '#f08a6a', 'glass'), facade('#1f4a52', '#ffb08a', 'glass'), facade('#8d8a94', '#c98a8a', 'office'),
        facade('#b9a58c', '#c97a6a', 'office'), facade('#c96f4a', '#b0788a', 'old'), facade('#d9a94f', '#a07890', 'old'),
        facade('#5f8a86', '#d08a70', 'old'), facade('#b55d67', '#d0a080', 'old')
    ];
    const roofMat = std(0x3b3540, .9), trimMat = std(0xe8dcc8, .7), tileMat = std(0x9c3f2d, .85), metalMat = std(0x555a66, .4, .8);
    // Pencereler her binada aynı ölçekte görünsün diye UV'leri boyuta göre ölçekle
    function facadeBox(w, h, d, mat, x, y, z) {
        const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
            const face = Math.floor(i / 4);
            uv.setXY(i, uv.getX(i) * (face < 2 ? d : w) / 22, uv.getY(i) * h / 27);
        }
        return mesh(geo, [mat, mat, roofMat, roofMat, mat, mat], x, y + h / 2, z);
    }
    const beacons = [];
    function tower(x, z, w, d) {
        const type = Math.floor(rnd() * 3), mat = facades[Math.floor(rnd() * 4)], h = range(26, 70);
        if (type === 0) { // kademeli gökdelen + anten
            let y = CURB, ww = w, dd = d;
            for (const f of [.55, .3, .15]) {
                facadeBox(ww, h * f, dd, mat, x, y, z);
                y += h * f;
                mesh(new THREE.BoxGeometry(ww + .5, .5, dd + .5), trimMat, x, y, z);
                ww *= .76;
                dd *= .76;
            }
            mesh(new THREE.CylinderGeometry(.08, .25, 9, 6), metalMat, x, y + 4.5, z);
            beacons.push(x, y + 9.2, z);
        }
        else if (type === 1) { // silindirik cam kule
            const r = Math.min(w, d) / 2;
            const geo = new THREE.CylinderGeometry(r, r, h, 28), uv = geo.attributes.uv;
            for (let i = 0; i < uv.count; i++)
                uv.setXY(i, uv.getX(i) * Math.round(2 * Math.PI * r / 22), uv.getY(i) * h / 27);
            mesh(geo, [mat, roofMat, roofMat], x, CURB + h / 2, z);
            for (const y of [4, h])
                mesh(new THREE.CylinderGeometry(r + .4, r + .4, .7, 28), trimMat, x, CURB + y, z);
            mesh(new THREE.SphereGeometry(r * .6, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), metalMat, x, CURB + h + .3, z);
        }
        else { // dikey kanatlı plaza
            facadeBox(w * .86, h, d * .86, mat, x, CURB, z);
            for (let k = -2; k <= 2; k++)
                for (const s of [-1, 1]) {
                    mesh(new THREE.BoxGeometry(.3, h, .5), metalMat, x + k * w * .18, CURB + h / 2, z + s * d * .44);
                    mesh(new THREE.BoxGeometry(.5, h, .3), metalMat, x + s * w * .44, CURB + h / 2, z + k * d * .18);
                }
            mesh(new THREE.BoxGeometry(w, 1.2, d), trimMat, x, CURB + h, z);
            mesh(new THREE.BoxGeometry(w * .4, 3, d * .3), roofMat, x, CURB + h + 2, z);
            beacons.push(x, CURB + h + 4, z);
        }
        solid(x, z, w, d, h);
    }
    function oldHouse(x, z, w, d) {
        const mat = facades[4 + Math.floor(rnd() * 4)], h = range(10, 17);
        facadeBox(w, h, d, mat, x, CURB, z);
        for (const y of [3.6, h])
            mesh(new THREE.BoxGeometry(w + .7, .35, d + .7), trimMat, x, CURB + y, z);
        for (const s of [-1, 1]) { // cumbalar
            facadeBox(w * .42, h - 4.4, 1.2, mat, x, CURB + 4, z + s * (d / 2 + .5));
            facadeBox(1.2, h - 4.4, d * .42, mat, x + s * (w / 2 + .5), CURB + 4, z);
            mesh(new THREE.BoxGeometry(w * .8, .15, 1.3), std(pick([0xb03a3a, 0x2f7a68, 0xd9a13a])), x, CURB + 3.1, z + s * (d / 2 + .7)).rotation.x = s * .22;
        }
        const roof = mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4), tileMat, x, CURB + h + 1.6, z);
        roof.scale.set(w + .8, 3, d + .8);
        mesh(new THREE.BoxGeometry(.8, 2, .8), tileMat, x + w * .22, CURB + h + 2.2, z);
        solid(x, z, w, d, h);
    }
    const trunkMat = std(0x5a3d2b), leafMats = [std(0x2f5d3a, .9), std(0x3f7040, .9), std(0x9a4f8a, .9) /* erguvan */];
    function tree(x, z) {
        mesh(new THREE.CylinderGeometry(.14, .24, 2.6, 7), trunkMat, x, 1.4, z);
        const mat = pick(leafMats);
        for (let i = 0; i < 4; i++)
            mesh(new THREE.IcosahedronGeometry(range(.8, 1.3), 1), mat, x + range(-.7, .7), range(2.9, 3.9), z + range(-.7, .7));
        solid(x, z, .5, .5, 3);
    }
    function galata(x, z) {
        const stone = canvasTex(512, 512, (g, w, h) => {
            g.fillStyle = '#7e6c5c';
            g.fillRect(0, 0, w, h);
            for (let y = 0; y < 16; y++)
                for (let k = -1; k < 12; k++) {
                    g.fillStyle = pick(['#b59c80', '#a89076', '#bfa689', '#9c866f']);
                    g.fillRect(k * 46 + (y % 2) * 23 + 2, y * 32 + 2, 42, 28);
                }
        });
        stone.repeat.set(3, 2);
        const sm = std(0xffffff, .95, 0, { map: stone });
        const cyl = (rt, rb, h, y, m, seg = 32) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
        cyl(7, 7.8, 30, 15, sm);
        cyl(8, 7, 1.2, 30.6, trimMat);
        cyl(6.2, 6.2, 5, 33.7, sm);
        const glow = std(0xffc878, .5, 0, { emissive: 0xffa640, emissiveIntensity: 1.1 });
        for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2;
            mesh(new THREE.BoxGeometry(1, 2.2, .3), glow, x + Math.sin(a) * 6.2, 33.7, z + Math.cos(a) * 6.2).rotation.y = a;
            mesh(new THREE.BoxGeometry(.15, 1.2, .15), metalMat, x + Math.sin(a + .2) * 7.8, 31.8, z + Math.cos(a + .2) * 7.8);
        }
        cyl(6.8, 6.8, .5, 36.4, trimMat);
        mesh(new THREE.ConeGeometry(6.4, 13, 32), std(0x3d4a5c, .5, .5), x, 43, z);
        cyl(.1, .1, 4, 51, metalMat, 6);
        solid(x, z, 14.5, 14.5, 36);
    }
    const lamps = [];
    for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
            const cx = roadAt(i) + PITCH / 2, cz = roadAt(j) + PITCH / 2;
            // Kaldırım (bordür yüksekliği gerçek fizik gövdesi)
            mesh(new THREE.BoxGeometry(BLOCK, CURB, BLOCK), [trimMat, trimMat, std(0xffffff, .9, 0, { map: pavingTex }), trimMat, trimMat, trimMat], cx, CURB / 2, cz, scene, false);
            const slab = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(BLOCK / 2, CURB / 2, BLOCK / 2)) });
            slab.position.set(cx, CURB / 2, cz);
            world.addBody(slab);
            if (i === 2 && j === 2) { // meydan: Galata Kulesi
                galata(cx, cz);
                for (const a of [-20, -7, 7, 20]) {
                    tree(cx + a, cz - 22);
                    tree(cx + a, cz + 22);
                }
            }
            else {
                const old = (i + j) % 3 === 0 || j === N - 1;
                for (const sx of [-1, 1])
                    for (const sz of [-1, 1]) {
                        const x = cx + sx * 14.5, z = cz + sz * 14.5;
                        if (old)
                            oldHouse(x, z, range(16, 19), range(16, 19));
                        else
                            tower(x, z, range(14, 20), range(14, 20));
                    }
                tree(cx, cz - 25);
                tree(cx, cz + 25);
            }
            for (const s of [-1, 1])
                for (const t of [-15, 15]) {
                    lamps.push({ x: cx + s * (BLOCK / 2 - .8), z: cz + t, dx: s, dz: 0 });
                    lamps.push({ x: cx + t, z: cz + s * (BLOCK / 2 - .8), dx: 0, dz: s });
                }
        }
    { // Sokak lambaları (instancing) + ışık havuzları + yakın lambalara gerçek ışık
        const d = new THREE.Object3D();
        const inst = (geo, mat, place) => {
            const m = new THREE.InstancedMesh(geo, mat, lamps.length);
            lamps.forEach((l, i) => { d.rotation.set(0, Math.atan2(l.dx, l.dz), 0); d.scale.setScalar(1); place(l); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
            scene.add(m);
            return m;
        };
        inst(new THREE.CylinderGeometry(.09, .16, 6, 8), metalMat, (l) => d.position.set(l.x, 3, l.z)).castShadow = true;
        inst(new THREE.BoxGeometry(.12, .12, 1.8), metalMat, (l) => d.position.set(l.x + l.dx * .85, 5.95, l.z + l.dz * .85));
        inst(new THREE.BoxGeometry(.45, .2, .75), std(0xfff0c8, .4, 0, { emissive: 0xffc070, emissiveIntensity: 2.5 }), (l) => d.position.set(l.x + l.dx * 1.7, 5.86, l.z + l.dz * 1.7));
        inst(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa040, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending }), (l) => d.position.set(l.x + l.dx * 1.9, CURB + .03, l.z + l.dz * 1.9));
        lamps.forEach(l => solid(l.x, l.z, .3, .3, 6));
        const points = (arr, size, color) => {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
            const p = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
            scene.add(p);
            return p;
        };
        points(lamps.flatMap(l => [l.x + l.dx * 1.7, 5.75, l.z + l.dz * 1.7]), 3.2, 0xffc680);
        points(beacons, 4, 0xff3040);
    }
    const lampLights = Array.from({ length: 6 }, () => { const p = new THREE.PointLight(0xffb060, 45, 24, 1.8); scene.add(p); return p; });
    // Boğaz, köprü ve karşı kıyı silüeti (+z yönü)
    const waterTex = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#25345a';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) {
            g.fillStyle = pick(['#3b4a75', '#1b2745', '#8a5a6a', '#d0805a55']);
            g.fillRect(rnd() * w, rnd() * h, range(6, 28), 2);
        }
    });
    waterTex.repeat.set(40, 12);
    flat(1500, 380, std(0xffffff, .18, .5, { map: waterTex }), 0, -.05, HALF + ROAD / 2 + 190);
    const EDGE = HALF + ROAD / 2;
    for (let x = -HALF; x <= HALF; x += 4)
        if (Math.abs(x - 16) > 6)
            mesh(new THREE.BoxGeometry(.15, 1.1, .15), metalMat, x, .55, EDGE - .3);
    for (const [a, b] of [[-HALF, 10], [22, HALF]])
        mesh(new THREE.BoxGeometry(b - a, .12, .2), trimMat, (a + b) / 2, 1.1, EDGE - .3);
    mesh(new THREE.BoxGeometry(6, .12, 11), trimMat, 16, .02, EDGE + 4.5); // ahşap iskele
    for (const [a, b] of [[-EDGE - 2, 10], [22, EDGE + 2]])
        solid((a + b) / 2, EDGE + 1, b - a, 2, 4);
    solid(0, -EDGE - 1, EDGE * 2 + 4, 2, 4);
    solid(EDGE + 1, 0, 2, EDGE * 2 + 4, 4);
    solid(-EDGE - 1, 0, 2, EDGE * 2 + 4, 4);
    {
        const red = std(0xb03040, .6, .3), lit = std(0xff6080, .5, 0, { emissive: 0xff2050, emissiveIntensity: 1.5 });
        const bz = HALF + 190;
        mesh(new THREE.BoxGeometry(620, 2, 9), red, 0, 22, bz, scene, false);
        for (const x of [-150, 150])
            for (const dz of [-6, 6])
                mesh(new THREE.BoxGeometry(5, 80, 3), red, x, 40, bz + dz, scene, false);
        for (const [a, b, ya, yb, sag] of [[-310, -150, 23, 80, 8], [-150, 150, 80, 80, 54], [150, 310, 80, 23, 8]])
            for (const dz of [-5, 5]) {
                const pts = [];
                for (let k = 0; k <= 24; k++) {
                    const t = k / 24;
                    pts.push(V3(a + (b - a) * t, ya + (yb - ya) * t - 4 * sag * t * (1 - t), bz + dz));
                }
                mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .35, 6), lit, 0, 0, 0, scene, false);
            }
        const shore = std(0x2a2238, 1), stone = std(0x6a5568, 1), dome = std(0x45566e, .6, .4);
        const fz = HALF + 340;
        mesh(new THREE.BoxGeometry(900, 10, 60), shore, 0, 2, fz + 20, scene, false);
        for (let i = 0; i < 90; i++) {
            const h = range(6, 26);
            mesh(new THREE.BoxGeometry(range(8, 16), h, 10), shore, range(-420, 420), 7 + h / 2, fz + range(0, 40), scene, false);
        }
        for (const mx of [-210, 70]) { // cami silüetleri
            mesh(new THREE.BoxGeometry(56, 22, 30), stone, mx, 18, fz - 6, scene, false);
            for (const [ox, r, y] of [[0, 17, 29], [-21, 9, 29], [21, 9, 29]])
                mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), dome, mx + ox, y, fz - 6, scene, false);
            for (const ox of [-40, -31, 31, 40]) {
                mesh(new THREE.CylinderGeometry(1.1, 1.5, 62, 8), stone, mx + ox, 38, fz - 6, scene, false);
                mesh(new THREE.ConeGeometry(1.7, 10, 8), dome, mx + ox, 74, fz - 6, scene, false);
                mesh(new THREE.CylinderGeometry(2.2, 2.2, 1, 8), trimMat, mx + ox, 56, fz - 6, scene, false);
            }
        }
    }
    const groundY = (x, z) => {
        const u = ((x + HALF) % PITCH + PITCH) % PITCH, v = ((z + HALF) % PITCH + PITCH) % PITCH, h = ROAD / 2;
        return Math.abs(x) < HALF && Math.abs(z) < HALF && u > h && u < PITCH - h && v > h && v < PITCH - h ? CURB : 0;
    };
    /* ───────────── 4B) İSTANBUL DETAYLARI ───────────── */
    function textTex(w, h, bg, fg, lines, size) {
        return canvasTex(w, h, (g) => {
            g.fillStyle = bg;
            g.fillRect(0, 0, w, h);
            g.fillStyle = fg;
            g.font = `bold ${size}px Arial`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            lines.forEach((t, i) => g.fillText(t, w / 2, h * (i + 1) / (lines.length + 1)));
        }, false);
    }
    const signMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: .55, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .25, transparent: true, alphaTest: .5 });
    const signs = {
        dur: signMat(canvasTex(256, 256, (g) => {
            const oct = (r) => { g.beginPath(); for (let i = 0; i < 8; i++) {
                const a = Math.PI / 8 + i * Math.PI / 4;
                g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
            } g.closePath(); g.fill(); };
            g.fillStyle = '#fff';
            oct(126);
            g.fillStyle = '#c8101e';
            oct(114);
            g.fillStyle = '#fff';
            g.font = 'bold 82px Arial';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('DUR', 128, 132);
        }, false)),
        yavas: signMat(canvasTex(256, 256, (g) => {
            const tri = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); };
            tri('#c8101e', [[128, 6], [252, 232], [4, 232]]);
            tri('#fff', [[128, 52], [214, 208], [42, 208]]);
            g.fillStyle = '#111';
            g.font = 'bold 38px Arial';
            g.textAlign = 'center';
            g.fillText('YAVAŞ', 128, 188);
        }, false)),
        bogaz: signMat(textTex(512, 256, '#1450a0', '#fff', ['BOĞAZİÇİ KÖPRÜSÜ  ↑', 'BEŞİKTAŞ  →'], 44)),
        kadikoy: signMat(textTex(512, 256, '#1450a0', '#fff', ['←  KADIKÖY', 'ÜSKÜDAR  ↑'], 52))
    };
    function signPost(x, z, type, ry) {
        const g = new THREE.Group();
        g.position.set(x, CURB, z);
        g.rotation.y = ry;
        scene.add(g);
        const wide = type === 'bogaz' || type === 'kadikoy';
        mesh(new THREE.CylinderGeometry(.06, .06, wide ? 4 : 2.6, 8), metalMat, 0, wide ? 2 : 1.3, 0, g);
        const plane = new THREE.PlaneGeometry(wide ? 2.6 : 1, wide ? 1.3 : 1);
        mesh(plane, signs[type], 0, wide ? 4.2 : 2.85, .08, g);
        const back = new THREE.MeshStandardMaterial({ map: signs[type].map, color: 0x303036, alphaTest: .5 });
        mesh(plane, back, 0, wide ? 4.2 : 2.85, .065, g).rotation.y = Math.PI; // tabelanın koyu arka yüzü
        solid(x, z, .25, .25, 3);
    }
    // Beyaz-kırmızı bordür taşları
    {
        const stripes = canvasTex(64, 16, (g) => { g.fillStyle = '#e8e4da'; g.fillRect(0, 0, 32, 16); g.fillStyle = '#b9242c'; g.fillRect(32, 0, 32, 16); });
        stripes.repeat.set(BLOCK / 2, 1);
        const kerbs = new THREE.InstancedMesh(new THREE.BoxGeometry(BLOCK, CURB + .025, .34), std(0xffffff, .8, 0, { map: stripes }), N * N * 4);
        const d = new THREE.Object3D();
        let n = 0;
        for (let i = 0; i < N; i++)
            for (let j = 0; j < N; j++) {
                const cx = roadAt(i) + PITCH / 2, cz = roadAt(j) + PITCH / 2;
                for (const s of [-1, 1])
                    for (const vertical of [false, true]) {
                        d.position.set(cx + (vertical ? s * (BLOCK / 2 - .16) : 0), (CURB + .025) / 2, cz + (vertical ? 0 : s * (BLOCK / 2 - .16)));
                        d.rotation.y = vertical ? Math.PI / 2 : 0;
                        d.updateMatrix();
                        kerbs.setMatrixAt(n++, d.matrix);
                    }
            }
        kerbs.receiveShadow = true;
        scene.add(kerbs);
    }
    const binMat = std(0x1f7a45, .55, .3), binLabel = signMat(textTex(128, 64, '#e8e4da', '#1f7a45', ['ÇÖP'], 34));
    function trashBin(x, z, ry) {
        const g = new THREE.Group();
        g.position.set(x, CURB, z);
        g.rotation.y = ry;
        scene.add(g);
        mesh(new THREE.CylinderGeometry(.36, .3, .95, 14), binMat, 0, .55, 0, g);
        mesh(new THREE.SphereGeometry(.39, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), binMat, 0, 1.02, 0, g).scale.y = .55;
        mesh(new THREE.PlaneGeometry(.36, .18), binLabel, 0, .66, .37, g);
        solid(x, z, .75, .75, 1.3);
    }
    const stopGlass = new THREE.MeshStandardMaterial({ color: 0x9ac4e0, roughness: .1, metalness: .4, transparent: true, opacity: .35 });
    const stopSign = signMat(textTex(512, 96, '#c8102e', '#fff', ['İETT  •  DURAK'], 52));
    const stopAd = signMat(textTex(256, 320, '#14385c', '#ffd27a', ['500T', 'TUZLA', 'CEVİZLİBAĞ'], 34));
    // ry = ±PI/2: durak yola (±x) bakar
    function busStop(x, z, ry) {
        const g = new THREE.Group();
        g.position.set(x, CURB, z);
        g.rotation.y = ry;
        scene.add(g);
        const box = (w, h, d, m, px, py, pz) => mesh(new THREE.BoxGeometry(w, h, d), m, px, py, pz, g);
        for (const px of [-1.9, 1.9])
            for (const pz of [-.6, .6])
                box(.09, 2.5, .09, metalMat, px, 1.25, pz);
        box(4.2, .12, 1.7, std(0xc8102e, .5, .3), 0, 2.56, .05);
        box(2.6, 1.8, .05, stopGlass, -.55, 1.3, -.62);
        box(1.1, 1.5, .1, metalMat, 1.3, 1.3, -.62);
        mesh(new THREE.PlaneGeometry(1, 1.35), stopAd, 1.3, 1.3, -.56, g);
        mesh(new THREE.PlaneGeometry(3.4, .5), stopSign, 0, 2.88, .6, g);
        box(2.4, .1, .45, std(0x8a5a34, .7), -.5, .55, -.3);
        for (const px of [-1.5, .5])
            box(.08, .5, .35, metalMat, px, .27, -.3);
        solid(x - Math.sin(ry) * .6, z, .25, 4, 2.6);
    }
    const cartRed = std(0xc3202c, .5, .15), cartWhite = std(0xf2ede2, .6), simitMat = std(0xb8702c, .75);
    const awningTex = canvasTex(128, 32, (g) => { for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#f4efe4' : '#c3202c';
        g.fillRect(i * 16, 0, 16, 32);
    } }, false);
    const simitSign = signMat(textTex(256, 64, '#c3202c', '#fff', ['TAZE SİMİT'], 36));
    const simitCarts = [];
    function simitCart(x, z, ry) {
        const g = new THREE.Group();
        g.position.set(x, CURB, z);
        g.rotation.y = ry;
        scene.add(g);
        const box = (w, h, d, m, px, py, pz) => mesh(new THREE.BoxGeometry(w, h, d), m, px, py, pz, g);
        box(1.8, .6, .9, cartRed, 0, .75, 0);
        box(1.86, .08, .96, cartWhite, 0, 1.09, 0);
        box(1.6, .6, .75, stopGlass, 0, 1.43, 0);
        box(1.7, .06, .82, cartRed, 0, 1.76, 0);
        for (let i = 0; i < 5; i++)
            for (let k = 0; k < 3; k++)
                mesh(new THREE.TorusGeometry(.11, .032, 8, 18), simitMat, -.58 + i * .29 + (k % 2) * .05, 1.17 + k * .07, -.12 + (k % 2) * .18, g).rotation.x = Math.PI / 2;
        for (const px of [-.86, .86])
            for (const pz of [-.42, .42])
                box(.05, 1.3, .05, metalMat, px, 1.75, pz);
        mesh(new THREE.CylinderGeometry(.62, .62, 2.05, 20, 1, true, 0, Math.PI), std(0xffffff, .8, 0, { map: awningTex, side: THREE.DoubleSide }), 0, 2.35, 0, g).rotation.z = Math.PI / 2;
        mesh(new THREE.PlaneGeometry(1.3, .32), simitSign, 0, .78, .47, g);
        for (const px of [-.6, .6])
            for (const pz of [-.5, .5]) {
                mesh(new THREE.TorusGeometry(.27, .045, 8, 22), std(0x151515, .9), px, .3, pz, g);
                mesh(new THREE.BoxGeometry(.48, .035, .03), metalMat, px, .3, pz, g);
                mesh(new THREE.BoxGeometry(.035, .48, .03), metalMat, px, .3, pz, g);
            }
        box(.06, .06, .9, metalMat, 1.1, .95, 0);
        box(.3, .06, .06, metalMat, 1.0, .95, .42);
        box(.3, .06, .06, metalMat, 1.0, .95, -.42);
        solid(x, z, 2.1, 1.3, 2.2);
        simitCarts.push(V3(x, CURB, z));
    }
    // Park etmiş sarı taksiler
    const taxiYellow = new THREE.MeshPhysicalMaterial({ color: 0xffc400, roughness: .35, metalness: .25, clearcoat: 1 });
    const taxiBlack = std(0x111114, .5, .3), taxiGlass = std(0x1c2638, .08, .7);
    const checker = canvasTex(256, 32, (g) => { for (let x = 0; x < 16; x++)
        for (let y = 0; y < 2; y++) {
            g.fillStyle = (x + y) % 2 ? '#111' : '#ffd21a';
            g.fillRect(x * 16, y * 16, 16, 16);
        } }, false);
    const taxiSign = signMat(textTex(256, 96, '#ffd21a', '#111', ['TAKSİ'], 60));
    function taxi(x, z, ry) {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = ry;
        scene.add(g);
        const box = (w, h, d, m, px, py, pz) => mesh(new THREE.BoxGeometry(w, h, d), m, px, py, pz, g);
        const profile = (pts, width, m) => {
            const sh = new THREE.Shape();
            pts.forEach(([a, b], i) => i ? sh.lineTo(a, b) : sh.moveTo(a, b));
            const geo = new THREE.ExtrudeGeometry(sh, { depth: width - .12, bevelThickness: .06, bevelSize: .05, bevelSegments: 2 });
            geo.rotateY(-Math.PI / 2);
            geo.translate(width / 2 - .06, 0, 0);
            return mesh(geo, m, 0, 0, 0, g);
        };
        profile([[-2.15, .42], [2.1, .42], [2.2, .72], [1.95, .9], [.95, 1], [-2.1, 1.02]], 1.86, taxiYellow);
        profile([[-1.5, 1], [.95, .98], [.35, 1.5], [-1.1, 1.52]], 1.66, taxiGlass);
        box(1.7, .08, 1.5, taxiYellow, 0, 1.55, -.38);
        for (const px of [-.82, .82])
            box(.07, .55, .1, taxiYellow, px, 1.27, -.35);
        box(.7, .24, .28, taxiBlack, 0, 1.72, -.35);
        for (const s of [-1, 1])
            mesh(new THREE.PlaneGeometry(.66, .22), taxiSign, 0, 1.73, -.35 + s * .15, g).rotation.y = s < 0 ? Math.PI : 0;
        for (const s of [-1, 1])
            mesh(new THREE.PlaneGeometry(2.5, .17), std(0xffffff, .5, 0, { map: checker }), s * .945, .74, -.05, g).rotation.y = s * Math.PI / 2;
        box(1.8, .2, .18, taxiBlack, 0, .5, 2.18);
        box(1.8, .2, .18, taxiBlack, 0, .5, -2.16);
        for (const px of [-.62, .62]) {
            box(.34, .12, .06, std(0xfff6d0, .3, 0, { emissive: 0xffe9a0, emissiveIntensity: .8 }), px, .75, 2.23);
            box(.34, .12, .06, std(0x800010, .3, 0, { emissive: 0xc00010, emissiveIntensity: .7 }), px, .82, -2.18);
        }
        for (const px of [-.9, .9])
            for (const pz of [-1.35, 1.4]) {
                mesh(new THREE.CylinderGeometry(.38, .38, .28, 22), taxiBlack, px, .38, pz, g).rotation.z = Math.PI / 2;
                mesh(new THREE.CylinderGeometry(.2, .2, .3, 12), metalMat, px, .38, pz, g).rotation.z = Math.PI / 2;
            }
        const turned = Math.abs(Math.sin(ry)) > .5;
        solid(x, z, turned ? 4.5 : 2, turned ? 2 : 4.5, 1.6);
    }
    taxi(44.2, 30, 0);
    taxi(31.8, -18, Math.PI);
    taxi(-32, 12, 0);
    taxi(14, -32, Math.PI / 2);
    taxi(-16, 44, -Math.PI / 2);
    taxi(108, -10, 0);
    taxi(-108, -60, Math.PI);
    taxi(56, 108, Math.PI / 2);
    // Kaldırım mobilyalarını bloklara dağıt
    for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
            const cx = roadAt(i) + PITCH / 2, cz = roadAt(j) + PITCH / 2;
            trashBin(cx - 28.6, cz + 7, -Math.PI / 2);
            trashBin(cx + 6, cz + 28.6, 0);
            if ((i + j) % 2 === 0)
                busStop(cx + 27.8, cz - 4, Math.PI / 2);
            else
                busStop(cx - 27.8, cz - 4, -Math.PI / 2);
            if ((i * 3 + j) % 4 === 0)
                simitCart(cx - 8, cz - 27.8, Math.PI);
            signPost(cx + 28.8, cz + 28.8, 'dur', 0);
            signPost(cx - 28.8, cz - 28.8, 'yavas', Math.PI);
            if ((i + j) % 2 === 0)
                signPost(cx + 28.8, cz - 28.8, 'bogaz', Math.PI);
            else
                signPost(cx - 28.8, cz + 28.8, 'kadikoy', 0);
        }
    simitCart(27.5, 12, Math.PI / 2); // başlangıç noktasının yanında
    // Ufuk çizgisi: dört yönde cami silüetleri, köprüde askı halatları ve ışıklar
    {
        const silhouette = new THREE.MeshBasicMaterial({ color: 0x3a2440, fog: false });
        const window_ = new THREE.MeshBasicMaterial({ color: 0xffc070, fog: false });
        const mosque = (x, z, ry, k) => {
            const g = new THREE.Group();
            g.position.set(x, 0, z);
            g.rotation.y = ry;
            g.scale.setScalar(k);
            scene.add(g);
            const add = (geo, m, px, py, pz = 0) => mesh(geo, m, px, py, pz, g, false);
            add(new THREE.SphereGeometry(58, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), silhouette, 0, -30).scale.set(1.6, .8, .7); // tepe
            add(new THREE.BoxGeometry(48, 18, 26), silhouette, 0, 22);
            add(new THREE.CylinderGeometry(14, 14, 7, 24), silhouette, 0, 34);
            for (const [ox, r, y] of [[0, 15, 37], [-18, 8, 31], [18, 8, 31], [-9, 6, 33], [9, 6, 33]])
                add(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), silhouette, ox, y);
            for (const ox of [-34, -27, 27, 34]) {
                add(new THREE.CylinderGeometry(.8, 1.2, 58, 8), silhouette, ox, 42);
                add(new THREE.ConeGeometry(1.4, 10, 8), silhouette, ox, 76);
                add(new THREE.CylinderGeometry(1.9, 1.9, .8, 10), window_, ox, 56);
            }
            for (let i = -5; i <= 5; i++)
                add(new THREE.BoxGeometry(1.2, 2.4, .4), window_, i * 4, 24, 13.2);
        };
        const far = EDGE + 130;
        mosque(-far, -40, Math.PI / 2, 1);
        mosque(far, 60, -Math.PI / 2, .85);
        mosque(40, -far, 0, 1.15);
        mosque(-150, -far - 30, 0, .7);
        const bz = HALF + 190, cable = new THREE.MeshBasicMaterial({ color: 0xffd0e0, fog: false }), bulbs = [];
        for (const dz of [-5, 5]) {
            for (let x = -140; x <= 140; x += 10) { // düşey askı halatları
                const t = (x + 150) / 300, y = 80 - 4 * 54 * t * (1 - t);
                mesh(new THREE.BoxGeometry(.18, y - 23, .18), cable, x, (y + 23) / 2, bz + dz, scene, false);
            }
            for (let x = -310; x <= 310; x += 9)
                bulbs.push(x, 23.4, bz + dz);
        }
        for (const x of [-150, 150])
            for (const dz of [-6, 6]) {
                for (let y = 8; y <= 80; y += 8)
                    bulbs.push(x, y, bz + dz - 2);
                mesh(new THREE.BoxGeometry(5, 3, 14), cable, x, 80, bz, scene, false);
            }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
        scene.add(new THREE.Points(bg, new THREE.PointsMaterial({ map: glowTex, color: 0x9fd0ff, size: 6, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));
    }
    /* ───────────── 5) KARAKTER ───────────── */
    function createHuman() {
        const cloth = (base, detail) => std(0xffffff, .85, 0, { map: canvasTex(256, 256, (g, w, h) => {
                g.fillStyle = base;
                g.fillRect(0, 0, w, h);
                speckle(g, w, h, 3500, ['#0002', '#fff1']);
                detail?.(g, w, h);
            }) });
        const jacket = cloth('#7c2f2f', (g, w, h) => {
            g.fillStyle = '#1b1414';
            g.fillRect(0, 0, 3, h);
            g.fillRect(w - 3, 0, 3, h); // fermuar (ön = u 0)
            g.strokeStyle = '#3c1515';
            g.lineWidth = 4;
            g.strokeRect(14, 150, 30, 40);
            g.strokeRect(w - 44, 150, 30, 40);
            g.fillStyle = '#e8dcc8';
            g.fillRect(0, 232, w, 7);
        });
        const sleeve = cloth('#7c2f2f', (g, w) => { g.fillStyle = '#e8dcc8'; g.fillRect(0, 40, w, 8); });
        const jeans = cloth('#2e456b', (g, w, h) => { for (let x = 0; x < w; x += 4) {
            g.fillStyle = '#ffffff0d';
            g.fillRect(x, 0, 1, h);
        } g.fillStyle = '#c9963a88'; g.fillRect(64, 0, 2, h); });
        const skinColor = '#c98e6c', skin = std(skinColor, .65), hair = std(0x1f140f, .9), shoe = std(0x22222a, .5), sole = std(0xe8e4da, .7);
        const face = std(0xffffff, .65, 0, { map: canvasTex(512, 256, (g, w, h) => {
                g.fillStyle = skinColor;
                g.fillRect(0, 0, w, h);
                for (const x of [108, 148]) {
                    g.fillStyle = '#f4ece4';
                    g.beginPath();
                    g.ellipse(x, 120, 9, 5, 0, 0, 7);
                    g.fill();
                    g.fillStyle = '#2a1a10';
                    g.beginPath();
                    g.arc(x, 120, 4, 0, 7);
                    g.fill();
                    g.fillStyle = '#24160f';
                    g.fillRect(x - 12, 106, 24, 5);
                }
                g.fillStyle = '#4a302455';
                g.beginPath();
                g.ellipse(128, 168, 38, 28, 0, 0, 7);
                g.fill(); // kirli sakal
                g.fillStyle = '#8e4a44';
                g.fillRect(112, 156, 32, 5);
            }, false) });
        const root = new THREE.Group(), hips = new THREE.Group();
        hips.position.y = .96;
        root.add(hips);
        const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
        const capsule = (r, len, mat, parent, y) => mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat, 0, y, 0, parent);
        const pelvis = capsule(.14, .08, jeans, hips, 0);
        pelvis.scale.set(1.15, 1, .85);
        mesh(new THREE.CylinderGeometry(.158, .158, .07, 18), shoe, 0, .08, 0, hips).scale.z = .82;
        const torso = group(hips, 0, .08, 0);
        mesh(new THREE.LatheGeometry([[0, 0], [.155, 0], [.165, .18], [.215, .38], [.205, .48], [.11, .55], [0, .56]].map(p => new THREE.Vector2(...p)), 24), jacket, 0, 0, 0, torso).scale.z = .66;
        mesh(new THREE.CylinderGeometry(.058, .065, .12, 12), skin, 0, .58, 0, torso);
        const head = group(torso, 0, .73, 0);
        mesh(new THREE.SphereGeometry(.125, 32, 24), face, 0, 0, 0, head).scale.set(.95, 1.15, 1);
        mesh(new THREE.SphereGeometry(.133, 28, 16, 0, Math.PI * 2, 0, Math.PI * .47), hair, 0, .022, -.008, head).rotation.x = -.35;
        mesh(new THREE.ConeGeometry(.022, .06, 8), skin, 0, -.012, .128, head).rotation.x = -.25;
        for (const s of [-1, 1])
            mesh(new THREE.SphereGeometry(.028, 10, 8), skin, s * .12, -.005, 0, head).scale.set(.5, 1, .8);
        const limbs = { arm: [], elbow: [], leg: [], knee: [] };
        for (const s of [1, -1]) { // 0 = sol (+x), 1 = sağ
            const arm = group(torso, s * .25, .45, 0);
            mesh(new THREE.SphereGeometry(.082, 14, 10), sleeve, 0, 0, 0, arm);
            capsule(.062, .22, sleeve, arm, -.14);
            const elbow = group(arm, 0, -.29, 0);
            capsule(.052, .18, sleeve, elbow, -.11);
            mesh(new THREE.BoxGeometry(.065, .11, .09), skin, 0, -.29, 0, elbow);
            mesh(new THREE.CapsuleGeometry(.016, .045, 3, 8), skin, -s * .012, -.28, .055, elbow).rotation.x = -.5;
            const leg = group(hips, s * .095, -.04, 0);
            capsule(.085, .28, jeans, leg, -.21);
            const knee = group(leg, 0, -.43, 0);
            capsule(.068, .28, jeans, knee, -.2);
            mesh(new THREE.BoxGeometry(.13, .09, .27), shoe, 0, -.425, .055, knee);
            mesh(new THREE.BoxGeometry(.14, .035, .29), sole, 0, -.47, .055, knee);
            limbs.arm.push(arm);
            limbs.elbow.push(elbow);
            limbs.leg.push(leg);
            limbs.knee.push(knee);
        }
        let phase = 0;
        function animate(dt, speed, time) {
            const run = clamp((speed - 2.2) / 4, 0, 1), move = clamp(speed / 2, 0, 1);
            phase += dt * (speed > .1 ? 3.6 + speed * 1.15 : 0);
            for (let i = 0; i < 2; i++) {
                const p = phase + i * Math.PI, side = i ? -1 : 1;
                const k = 1 - Math.exp(-18 * dt), ease = (o, v) => { o.rotation.x += (v - o.rotation.x) * k; };
                ease(limbs.leg[i], -Math.sin(p) * (.55 + run * .35) * move);
                ease(limbs.knee[i], (Math.max(0, Math.cos(p)) * (.8 + run * .9) + .05) * move);
                ease(limbs.arm[i], Math.sin(p) * (.45 + run * .5) * move);
                ease(limbs.elbow[i], -.15 - (.2 + run * 1.1) * move);
                limbs.arm[i].rotation.z = side * .08;
            }
            torso.rotation.x = damp(torso.rotation.x, .04 * move + .22 * run, 8, dt);
            torso.rotation.y = Math.sin(phase) * .09 * move;
            torso.scale.y = 1 + Math.sin(time * 1.8) * .008 * (1 - move);
            hips.position.y = .96 + (Math.abs(Math.cos(phase)) - .5) * (.04 + run * .07) * move;
        }
        function sit(t) {
            for (let i = 0; i < 2; i++) {
                limbs.leg[i].rotation.x = -1.45 * t;
                limbs.knee[i].rotation.x = .45 * t;
                limbs.arm[i].rotation.x = -.85 * t;
                limbs.elbow[i].rotation.x = -.55 * t;
            }
            for (let i = 0; i < 2; i++) {
                limbs.arm[i].rotation.z = 0;
            }
            torso.rotation.set(-.08 * t, 0, 0);
            hips.position.y = .96 - .42 * t;
        }
        // Nişan pozu: animasyonun üzerine k (0..1) ağırlığıyla bindirilir
        function aimPose(k, pitchAngle, kick) {
            const mix = (o, axis, v) => { o.rotation[axis] += (v - o.rotation[axis]) * k; };
            const up = -Math.PI / 2 + pitchAngle - kick;
            mix(limbs.arm[1], 'x', up);
            mix(limbs.arm[1], 'z', .08);
            mix(limbs.elbow[1], 'x', 0);
            mix(limbs.arm[0], 'x', up + .22);
            mix(limbs.arm[0], 'z', -.62);
            mix(limbs.elbow[0], 'x', -.3);
            mix(torso, 'y', 0);
        }
        // Silahlar: namlu +z yönünde modellenir, sağ ele takılır
        const gunMetal = std(0x23252b, .35, .85), gunGrip = std(0x17171a, .8, .1), gunWood = std(0x7a4a26, .6);
        const holder = new THREE.Group();
        holder.position.set(0, -.31, .02);
        holder.rotation.x = Math.PI / 2;
        limbs.elbow[1].add(holder);
        function makeGun(build, muzzleZ) {
            const g = new THREE.Group();
            holder.add(g);
            g.visible = false;
            const box = (w, h, d, m, x, y, z, rx = 0) => { const b = mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, g); b.rotation.x = rx; return b; };
            const tube = (r, len, m, y, z) => { mesh(new THREE.CylinderGeometry(r, r, len, 12), m, 0, y, z, g).rotation.x = Math.PI / 2; };
            build(box, tube);
            const muzzle = new THREE.Object3D();
            muzzle.position.set(0, .06, muzzleZ);
            g.add(muzzle);
            return { group: g, muzzle };
        }
        const guns = {
            pistol: makeGun((box, tube) => {
                box(.05, .065, .25, gunMetal, 0, .065, .07);
                box(.045, .03, .2, gunGrip, 0, .02, .06);
                box(.045, .14, .06, gunGrip, 0, -.045, -.015, .22);
                tube(.014, .03, gunMetal, .07, .205);
                box(.012, .016, .012, gunMetal, 0, .105, .18);
                box(.03, .016, .014, gunMetal, 0, .105, -.04);
                box(.012, .012, .08, gunMetal, 0, -.03, .055);
            }, .23),
            rifle: makeGun((box, tube) => {
                box(.065, .095, .34, gunMetal, 0, .055, .08);
                box(.06, .07, .22, gunWood, 0, .045, .36);
                tube(.017, .28, gunMetal, .065, .6);
                tube(.011, .24, gunMetal, .1, .42);
                box(.05, .12, .28, gunWood, 0, .02, -.22, -.12);
                box(.045, .12, .06, gunGrip, 0, -.045, -.02, .3);
                box(.045, .15, .075, gunMetal, 0, -.065, .15, -.25);
                box(.042, .09, .07, gunMetal, 0, -.165, .19, -.55);
                box(.014, .05, .014, gunMetal, 0, .11, .68);
                box(.035, .03, .02, gunMetal, 0, .115, .12);
            }, .75)
        };
        scene.add(root);
        return { root, animate, sit, aimPose, guns, getPhase: () => phase };
    }
    const human = createHuman();
    human.root.position.set(37.5, 0, 9);
    /* ───────────── 6) ARAÇ ───────────── */
    function createCar() {
        const group = new THREE.Group();
        scene.add(group);
        const paint = new THREE.MeshPhysicalMaterial({ color: 0xc8102e, metalness: .55, roughness: .3, clearcoat: 1, clearcoatRoughness: .08 });
        const black = std(0x101014, .45, .4), chrome = std(0xd8dce4, .15, 1);
        const glass = new THREE.MeshPhysicalMaterial({ color: 0x223048, metalness: .2, roughness: .05, transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide });
        // Yan profilden ekstrüzyon
        const extrude = (shape, width, mat, bevel = .08) => {
            const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel * .6, bevelSegments: 3, curveSegments: 16 });
            geo.rotateY(-Math.PI / 2);
            geo.translate(width / 2 - bevel, 0, 0);
            return mesh(geo, mat, 0, 0, 0, group);
        };
        const body = new THREE.Shape();
        body.moveTo(-2.15, -.2);
        body.lineTo(-1.89, -.2);
        body.absarc(-1.4, -.28, .5, Math.PI - .16, .16, true);
        body.lineTo(.91, -.2);
        body.absarc(1.4, -.28, .5, Math.PI - .16, .16, true);
        body.lineTo(2.18, -.2);
        body.quadraticCurveTo(2.36, .0, 2.22, .16);
        body.quadraticCurveTo(1.7, .36, .85, .46);
        body.lineTo(-1.45, .5);
        body.lineTo(-2.15, .46);
        body.quadraticCurveTo(-2.3, .2, -2.15, -.2);
        extrude(body, 1.94, paint, .12);
        const cabin = new THREE.Shape();
        cabin.moveTo(.9, .48);
        cabin.lineTo(.18, .98);
        cabin.quadraticCurveTo(-.4, 1.08, -.8, .96);
        cabin.lineTo(-1.5, .5);
        cabin.closePath();
        extrude(cabin, 1.62, glass, .05);
        const roof = new THREE.Shape();
        roof.moveTo(.2, .97);
        roof.quadraticCurveTo(-.4, 1.1, -.82, .96);
        roof.lineTo(-.8, .91);
        roof.quadraticCurveTo(-.4, 1.02, .17, .92);
        roof.closePath();
        extrude(roof, 1.66, paint, .04);
        const bar = (a, b, x, t = .07, mat = black, parent = group) => {
            const d = b.clone().sub(a), m = mesh(new THREE.BoxGeometry(t, t, d.length()), mat, 0, 0, 0, parent);
            m.position.copy(a).addScaledVector(d, .5);
            m.position.x = x;
            m.rotation.x = -Math.atan2(d.y, d.z);
            return m;
        };
        for (const x of [-.8, .8]) {
            bar(V3(0, .48, .9), V3(0, .98, .18), x, .08, paint);
            bar(V3(0, .96, -.8), V3(0, .5, -1.5), x, .12, paint);
        }
        // Kaput detayı, ızgara, tampon, difüzör, etek
        const box = (w, h, d, mat, x, y, z, p = group) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);
        for (const x of [-.32, .32])
            box(.16, .02, 1.05, black, x, .42, 1.45).rotation.x = .12;
        box(1.1, .16, .1, black, 0, -.02, 2.34);
        box(1.85, .08, .35, black, 0, -.21, 2.15);
        box(1.7, .18, .25, black, 0, -.12, -2.19);
        for (const x of [-.45, .45])
            mesh(new THREE.CylinderGeometry(.09, .09, .2, 16), chrome, x, -.14, -2.32, group).rotation.x = Math.PI / 2;
        for (const x of [-.98, .98])
            box(.08, .12, 1.7, black, x, -.17, 0);
        // Spoyler
        box(1.9, .06, .42, paint, 0, .82, -2.0).rotation.x = -.08;
        for (const x of [-.65, .65])
            box(.08, .34, .16, black, x, .64, -1.98);
        for (const x of [-.95, .95])
            box(.04, .2, .48, black, x, .82, -2.0);
        // Farlar ve stoplar
        const headMat = std(0xffffff, .2, .1, { emissive: 0xfff2cc, emissiveIntensity: 2.2 });
        const tailMat = std(0x660010, .3, .1, { emissive: 0xff1020, emissiveIntensity: 1 });
        for (const s of [-1, 1]) {
            box(.42, .09, .1, headMat, s * .66, .14, 2.25).rotation.y = s * .15;
            box(.55, .1, .08, tailMat, s * .6, .3, -2.29);
            const spot = new THREE.SpotLight(0xfff0d0, 140, 48, .48, .6, 1.5);
            spot.position.set(s * .66, .15, 2.35);
            spot.target.position.set(s * .66, -.5, 14);
            group.add(spot, spot.target);
        }
        // Plaka
        const plate = std(0xffffff, .5, 0, { map: canvasTex(256, 64, (g) => {
                g.fillStyle = '#f4f4f0';
                g.fillRect(0, 0, 256, 64);
                g.fillStyle = '#1b4aa0';
                g.fillRect(0, 0, 30, 64);
                g.fillStyle = '#111';
                g.font = 'bold 40px Arial';
                g.textAlign = 'center';
                g.fillText('34 IST 026', 143, 47);
            }, false) });
        mesh(new THREE.PlaneGeometry(.62, .16), plate, 0, .08, -2.31, group).rotation.y = Math.PI;
        // Sürücü kapısı (sol, +x) — ön menteşeli
        const door = new THREE.Group();
        door.position.set(.995, 0, .78);
        group.add(door);
        const ds = new THREE.Shape();
        ds.moveTo(0, -.14);
        ds.lineTo(-1.45, -.14);
        ds.lineTo(-1.5, .47);
        ds.lineTo(0, .45);
        ds.closePath();
        const dg = new THREE.ExtrudeGeometry(ds, { depth: .06, bevelEnabled: false });
        dg.rotateY(-Math.PI / 2);
        dg.translate(.05, 0, 0);
        mesh(dg, paint, 0, 0, 0, door);
        box(.03, .045, .2, chrome, .065, .32, -1.2, door);
        box(.2, .12, .24, paint, .14, .55, -.08, door); // sol ayna
        box(.2, .12, .24, paint, -1.04, .55, .7); // sağ ayna
        bar(V3(0, .5, -.9), V3(0, .92, -.56), -.16, .04, black, door);
        // Koltuklar ve direksiyon
        for (const x of [.38, -.38])
            box(.46, .5, .12, black, x, .55, -.66).rotation.x = -.15;
        mesh(new THREE.TorusGeometry(.16, .025, 8, 24), black, .38, .5, .46, group).rotation.x = -.35;
        // Tekerlekler
        const tread = canvasTex(256, 64, (g, w, h) => {
            g.fillStyle = '#17171a';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = '#303036';
            g.lineWidth = 4;
            for (let x = 0; x < w; x += 14) {
                g.beginPath();
                g.moveTo(x, 0);
                g.lineTo(x + 9, h / 2);
                g.lineTo(x, h);
                g.stroke();
            }
        });
        tread.repeat.set(3, 1);
        const tire = std(0xffffff, .95, 0, { map: tread }), side = std(0x141417, .9);
        const RADIUS = .42;
        const spots = [[.95, 1.4], [-.95, 1.4], [.95, -1.4], [-.95, -1.4]]; // ÖSol, ÖSağ, ASol, ASağ
        const wheels = spots.map(([x, z]) => {
            const pivot = new THREE.Group(), spin = new THREE.Group();
            pivot.position.set(x, -.28, z);
            pivot.add(spin);
            group.add(pivot);
            const s = Math.sign(x);
            const cyl = (r, w, mat, px = 0, open = false) => { const m = mesh(new THREE.CylinderGeometry(r, r, w, 32, 1, open), mat, px, 0, 0, spin); m.rotation.z = Math.PI / 2; return m; };
            cyl(RADIUS, .34, tire, 0, true);
            for (const e of [-1, 1]) {
                mesh(new THREE.RingGeometry(.27, RADIUS, 32), side, e * .17, 0, 0, spin).rotation.y = e * Math.PI / 2;
            }
            cyl(.27, .3, black);
            mesh(new THREE.TorusGeometry(.27, .025, 8, 32), chrome, s * .175, 0, 0, spin).rotation.y = Math.PI / 2;
            for (let k = 0; k < 5; k++) {
                const arm = new THREE.Group();
                arm.rotation.x = k / 5 * Math.PI * 2;
                spin.add(arm);
                box(.04, .25, .07, chrome, s * .17, .13, 0, arm);
            }
            cyl(.07, .05, chrome, s * .18);
            return { pivot, spin };
        });
        const chassis = new CANNON.Body({ mass: 1200, angularDamping: .4, linearDamping: .03, allowSleep: false });
        chassis.addShape(new CANNON.Box(new CANNON.Vec3(.98, .26, 2.2)), new CANNON.Vec3(0, .28, 0));
        chassis.addShape(new CANNON.Box(new CANNON.Vec3(.75, .24, .8)), new CANNON.Vec3(0, .76, -.35));
        chassis.position.set(34, 1, 16);
        const vehicle = new CANNON.RaycastVehicle({ chassisBody: chassis, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
        for (const [x, z] of spots)
            vehicle.addWheel({
                radius: RADIUS, directionLocal: new CANNON.Vec3(0, -1, 0), axleLocal: new CANNON.Vec3(-1, 0, 0),
                chassisConnectionPointLocal: new CANNON.Vec3(x, 0, z),
                suspensionStiffness: 34, suspensionRestLength: .35, maxSuspensionTravel: .22, maxSuspensionForce: 1e5,
                dampingRelaxation: 2.8, dampingCompression: 4.4, frictionSlip: 2.2, rollInfluence: .04,
                customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: true
            });
        vehicle.addToWorld(world);
        return { group, door, wheels, chassis, vehicle, tailMat, RADIUS, spin: 0, steer: 0, speed: 0, lateral: 0 };
    }
    const car = createCar();
    const carForward = () => V3(0, 0, 1).applyQuaternion(car.group.quaternion);
    const carPoint = (x, y, z) => V3(x, y, z).applyQuaternion(car.group.quaternion).add(car.group.position);
    // Lastik izi ve duman
    const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(.3, .7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x08080a, transparent: true, opacity: .55, depthWrite: false }), 800);
    skids.frustumCulled = false;
    skids.count = 0;
    scene.add(skids);
    let skidIndex = 0;
    const smoke = Array.from({ length: 50 }, () => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x999099, transparent: true, opacity: 0, depthWrite: false }));
        s.userData.life = 0;
        scene.add(s);
        return s;
    });
    let smokeIndex = 0;
    const dummy = new THREE.Object3D();
    function leaveSkid(wheelIndex) {
        const hit = car.vehicle.wheelInfos[wheelIndex].raycastResult.hitPointWorld;
        const f = carForward(), v = car.chassis.velocity;
        dummy.position.set(hit.x, hit.y + .02, hit.z);
        dummy.rotation.set(0, Math.hypot(v.x, v.z) > 1 ? Math.atan2(v.x, v.z) : Math.atan2(f.x, f.z), 0);
        dummy.updateMatrix();
        skids.setMatrixAt(skidIndex, dummy.matrix);
        skidIndex = (skidIndex + 1) % 800;
        skids.count = Math.min(skids.count + 1, 800);
        skids.instanceMatrix.needsUpdate = true;
        if (rnd() < .35) {
            const s = smoke[smokeIndex++ % smoke.length];
            s.position.set(hit.x, hit.y + .3, hit.z);
            s.userData.life = 1;
        }
    }
    /* ───────────── 6B) PROSEDÜREL SES (Web Audio API) ───────────── */
    const Sound = (() => {
        let ctx, master, noise, reverb, engine, skid, muted = false;
        const noiseSource = (loop) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = loop; return s; };
        const filter = (type, freq, q = 1) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
        const gainNode = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
        const chain = (...nodes) => nodes.reduce((a, b) => { a.connect(b); return b; });
        function envelope(peak, dur) {
            const g = ctx.createGain(), t = ctx.currentTime;
            g.gain.setValueAtTime(.0001, t);
            g.gain.exponentialRampToValueAtTime(peak, t + .004);
            g.gain.exponentialRampToValueAtTime(.0001, t + dur);
            return g;
        }
        function burst(type, freq, peak, dur, out = master) {
            const s = noiseSource(false), f = filter(type, freq), g = envelope(peak, dur);
            chain(s, f, g, out);
            s.start(0, Math.random() * 1.2, dur + .05);
            return f;
        }
        function tone(type, f0, f1, peak, dur) {
            const o = ctx.createOscillator(), g = envelope(peak, dur), t = ctx.currentTime;
            o.type = type;
            o.frequency.setValueAtTime(f0, t);
            o.frequency.exponentialRampToValueAtTime(f1, t + dur);
            chain(o, g, master);
            o.start();
            o.stop(t + dur + .02);
        }
        function init() {
            if (ctx) {
                ctx.resume();
                return;
            }
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC)
                return;
            ctx = new AC();
            master = gainNode(.7);
            chain(master, ctx.createDynamicsCompressor(), ctx.destination);
            noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const d = noise.getChannelData(0);
            for (let i = 0; i < d.length; i++)
                d[i] = Math.random() * 2 - 1;
            // Yankı: sönümlenen gürültüden üretilen darbe yanıtı
            const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
            for (let c = 0; c < 2; c++) {
                const a = ir.getChannelData(c);
                for (let i = 0; i < a.length; i++)
                    a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3);
            }
            reverb = ctx.createConvolver();
            reverb.buffer = ir;
            chain(reverb, gainNode(.4), master);
            // Motor: iki testere + bir alt kare osilatör
            const lp = filter('lowpass', 500, 4), eg = gainNode(0);
            const oscs = [['sawtooth', 1], ['sawtooth', 1.012], ['square', .5]].map(([type, ratio]) => {
                const o = ctx.createOscillator();
                o.type = type;
                o.frequency.value = 50 * ratio;
                o.connect(lp);
                o.start();
                return { o, ratio };
            });
            chain(lp, eg, master);
            engine = { oscs, lp, gain: eg };
            // Lastik cayırtısı: dar bant gürültü
            const sn = noiseSource(true), bp = filter('bandpass', 1500, 7), bp2 = filter('peaking', 2600, 5), sg = gainNode(0);
            bp2.gain.value = 12;
            chain(sn, bp, bp2, sg, master);
            sn.start();
            skid = { gain: sg, band: bp };
        }
        return {
            init,
            toggleMute() { muted = !muted; if (ctx)
                master.gain.value = muted ? 0 : .7; },
            suspend(off) { if (ctx)
                off ? ctx.suspend() : ctx.resume(); },
            drive(active, speed, throttle, slip) {
                if (!ctx)
                    return;
                const t = ctx.currentTime, v = Math.abs(speed);
                // Sanal vites: her viteste devir yükselir, vites atınca düşer
                const limits = [0, 11, 21, 32, 44, 60];
                let gear = 1;
                while (gear < 5 && v > limits[gear])
                    gear++;
                const rpm = clamp((v - limits[gear - 1]) / (limits[gear] - limits[gear - 1]), 0, 1.1);
                const freq = 42 + (gear === 1 ? rpm * 95 : 38 + rpm * 75) + gear * 4 + (throttle ? 8 : 0);
                for (const { o, ratio } of engine.oscs)
                    o.frequency.setTargetAtTime(freq * ratio, t, .06);
                engine.lp.frequency.setTargetAtTime(260 + freq * (throttle ? 9 : 4), t, .08);
                engine.gain.gain.setTargetAtTime(active ? (throttle ? .13 : .065) : 0, t, .12);
                skid.gain.gain.setTargetAtTime(active ? clamp(slip, 0, 1) * .3 : 0, t, .05);
                skid.band.frequency.setTargetAtTime(1200 + Math.min(v, 30) * 18, t, .05);
            },
            step(running, onPavement) {
                if (!ctx)
                    return;
                burst('lowpass', (onPavement ? 1100 : 650) + Math.random() * 200, running ? .3 : .16, .09);
                burst('highpass', 3200, running ? .07 : .035, .035);
            },
            shot(rifle) {
                if (!ctx)
                    return;
                const bus = gainNode(1);
                bus.connect(master);
                bus.connect(reverb);
                burst('lowpass', rifle ? 4200 : 6000, .9, rifle ? .16 : .2, bus).frequency.exponentialRampToValueAtTime(400, ctx.currentTime + .15);
                burst('highpass', 2500, .5, .05, bus);
                tone('sine', rifle ? 150 : 190, 40, .9, .14);
            },
            impact(metal) {
                if (!ctx)
                    return;
                burst('bandpass', metal ? 3800 : 1800, .25, .07);
                if (metal)
                    tone('triangle', 2400, 700, .07, .18);
            },
            horn() { if (!ctx)
                return; tone('square', 392, 390, .09, .45); tone('square', 494, 492, .09, .45); },
            cash() { if (!ctx)
                return; tone('triangle', 880, 880, .2, .09); tone('sine', 1320, 1320, .15, .22); },
            crash() { if (!ctx)
                return; burst('lowpass', 900, .8, .35); tone('sine', 90, 35, .6, .3); }
        };
    })();
    document.addEventListener('visibilitychange', () => Sound.suspend(document.hidden));
    /* ───────────── 6C) SİLAH, EFEKTLER, OYUNCU DURUMU ───────────── */
    const player = { money: 500, health: 100, armor: 100, weapon: 'pistol', heat: 0, calm: 0 };
    const WEAPONS = { pistol: { rate: .24, auto: false, spread: .006, kick: .022 }, rifle: { rate: .1, auto: true, spread: .012, kick: .016 } };
    // Mermilerin çarpabileceği nesneler (efektlerden ÖNCE toplanır)
    const shootables = scene.children.filter((o) => (o.isMesh || o.isGroup) && o !== sky && o !== human.root);
    const raycaster = new THREE.Raycaster();
    const flashTex = canvasTex(128, 128, (g) => {
        g.translate(64, 64);
        for (let i = 0; i < 14; i++) {
            g.rotate(Math.PI / 7);
            g.fillStyle = i % 2 ? '#ffb030' : '#fff0a0';
            g.beginPath();
            g.moveTo(0, -7);
            g.lineTo(i % 3 ? 42 : 63, 0);
            g.lineTo(0, 7);
            g.fill();
        }
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(0, 0, 15, 0, 7);
        g.fill();
    }, false);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.visible = false;
    scene.add(flash);
    const flashLight = new THREE.PointLight(0xffb050, 0, 12, 1.6);
    scene.add(flashLight);
    let flashTime = 0;
    const tracerGeo = new THREE.BoxGeometry(.018, .018, 1);
    const tracers = Array.from({ length: 14 }, () => {
        const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        m.visible = false;
        scene.add(m);
        return m;
    });
    let tracerIndex = 0;
    const SPARKS = 500;
    const sparkPos = new Float32Array(SPARKS * 3).fill(-999);
    const sparkData = Array.from({ length: SPARKS }, () => ({ life: 0, v: V3() }));
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffc860, size: .13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sparks.frustumCulled = false;
    scene.add(sparks);
    let sparkIndex = 0;
    function spawnSparks(point, normal, count) {
        for (let i = 0; i < count; i++) {
            const n = sparkIndex++ % SPARKS, d = sparkData[n];
            d.life = .25 + Math.random() * .45;
            d.v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(5).addScaledVector(normal, 2 + Math.random() * 3);
            sparkPos.set([point.x, point.y, point.z], n * 3);
        }
    }
    const holeGeo = new THREE.CircleGeometry(.045, 8);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x0b0a0c, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const holes = [];
    let holeIndex = 0;
    function updateEffects(dt) {
        flashTime -= dt;
        flash.visible = flashTime > 0;
        flashLight.intensity = flashTime > 0 ? 25 : 0;
        for (const t of tracers)
            if (t.visible) {
                t.material.opacity -= dt * 9;
                if (t.material.opacity <= 0)
                    t.visible = false;
            }
        for (let i = 0; i < SPARKS; i++) {
            const d = sparkData[i];
            if (d.life <= 0)
                continue;
            d.life -= dt;
            d.v.y -= 14 * dt;
            sparkPos[i * 3] += d.v.x * dt;
            sparkPos[i * 3 + 1] += d.v.y * dt;
            sparkPos[i * 3 + 2] += d.v.z * dt;
            if (sparkPos[i * 3 + 1] < .02) {
                sparkPos[i * 3 + 1] = .02;
                d.v.y *= -.4;
            }
            if (d.life <= 0)
                sparkPos[i * 3 + 1] = -999;
        }
        sparkGeo.attributes.position.needsUpdate = true;
    }
    const solidHit = (h) => {
        const m = h.object.material;
        return !(m && !Array.isArray(m) && m.transparent && m.depthWrite === false);
    };
    const inGroup = (o, group) => { for (; o; o = o.parent)
        if (o === group)
            return true; return false; };
    function fireShot(spreadScale) {
        if (player.health <= 0)
            return;
        window.HOOKS?.shot?.();
        const w = WEAPONS[player.weapon], gun = human.guns[player.weapon];
        camera.updateMatrixWorld();
        const dir = camera.getWorldDirection(V3());
        const spread = w.spread * spreadScale;
        dir.x += (Math.random() - .5) * spread;
        dir.y += (Math.random() - .5) * spread;
        dir.z += (Math.random() - .5) * spread;
        dir.normalize();
        // Işın karakterin hizasından başlar; kamera arkasındaki nesneler vurulmaz
        const origin = camera.position.clone().addScaledVector(dir, camDist * .9);
        raycaster.set(origin, dir);
        raycaster.far = 250;
        let hit = raycaster.intersectObjects(shootables, true).find(solidHit);
        const end = hit ? hit.point.clone() : origin.clone().addScaledVector(dir, 200);
        const muzzle = gun.muzzle.getWorldPosition(V3());
        // Namlu ile hedef arasında engel varsa mermi orada durur
        const path = end.clone().sub(muzzle), length = path.length();
        raycaster.set(muzzle, path.clone().normalize());
        raycaster.far = length - .05;
        const blocked = raycaster.intersectObjects(shootables, true).find(solidHit);
        if (blocked) {
            hit = blocked;
            end.copy(blocked.point);
        }
        flash.position.copy(muzzle);
        flash.scale.setScalar(.35 + Math.random() * .25);
        flash.material.rotation = Math.random() * 6.3;
        flashLight.position.copy(muzzle);
        flashTime = .055;
        const tracer = tracers[tracerIndex++ % tracers.length];
        tracer.position.copy(muzzle).lerp(end, .5);
        tracer.lookAt(end);
        tracer.scale.z = muzzle.distanceTo(end);
        tracer.material.opacity = .85;
        tracer.visible = true;
        Sound.shot(player.weapon === 'rifle');
        let hitVehicle = false;
        if (hit) {
            const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : dir.clone().negate();
            if (normal.dot(dir) > 0)
                normal.negate();
            const onCar = inGroup(hit.object, car.group);
            hitVehicle = onCar;
            spawnSparks(hit.point, normal, onCar ? 26 : 16);
            Sound.impact(onCar);
            if (onCar) {
                const p = car.chassis.position;
                car.chassis.applyImpulse(new CANNON.Vec3(dir.x * 90, dir.y * 90, dir.z * 90), new CANNON.Vec3(hit.point.x - p.x, hit.point.y - p.y, hit.point.z - p.z));
            }
            else if (!hit.object.isInstancedMesh) {
                let hole = holes[holeIndex];
                if (!hole) {
                    hole = holes[holeIndex] = new THREE.Mesh(holeGeo, holeMat);
                    scene.add(hole);
                }
                holeIndex = (holeIndex + 1) % 80;
                hole.position.copy(hit.point).addScaledVector(normal, .012);
                hole.lookAt(hole.position.clone().add(normal));
            }
        }
        player.heat = Math.min(5, player.heat + (hitVehicle ? .5 : .16));
        player.calm = 0;
    }
    function damage(amount) {
        const absorbed = Math.min(player.armor, amount);
        player.armor -= absorbed;
        player.health = Math.max(0, player.health - (amount - absorbed));
    }
    let crashCooldown = 0;
    car.chassis.addEventListener('collide', (e) => {
        const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (impact < 9 || crashCooldown > 0 || state !== 'drive')
            return;
        crashCooldown = .6;
        damage((impact - 8) * 3);
        Sound.crash();
    });
    /* ───────────── 7) KONTROLLER ───────────── */
    const keys = {};
    let state = 'foot', transition = 0, from = V3(), fromHeading = 0;
    let yaw = 0, pitch = .18, zoom = 1, lastMouse = 0, heading = 0, footSpeed = 0, velY = 0, flipTime = 0;
    const overlay = document.getElementById('overlay'), startBtn = document.getElementById('start');
    const canvas = renderer.domElement;
    const lock = () => { try {
        canvas.requestPointerLock()?.catch?.(() => { });
    }
    catch { /* desteklenmiyorsa sürükleyerek bak */ } };
    startBtn.addEventListener('click', () => { overlay.classList.add('hidden'); startBtn.blur(); Sound.init(); lock(); });
    canvas.addEventListener('click', lock);
    const mouse = { fire: false, aim: false, clicked: false };
    let everLocked = false;
    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === canvas)
            everLocked = true;
        else
            mouse.fire = mouse.aim = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
        Sound.init();
        if (e.button === 2) {
            mouse.aim = true;
            if (document.pointerLockElement !== canvas)
                lock();
        }
        // Fareyi kilitleyen ilk tıklama ateş etmez
        if (e.button === 0 && (document.pointerLockElement === canvas || !everLocked)) {
            mouse.fire = true;
            mouse.clicked = true;
        }
    });
    addEventListener('mouseup', e => { if (e.button === 0)
        mouse.fire = false; if (e.button === 2)
        mouse.aim = false; });
    addEventListener('mousemove', e => {
        if (document.pointerLockElement !== canvas && !(e.buttons & 3))
            return;
        const sens = mouse.aim ? .6 : 1;
        yaw -= e.movementX * .0025 * sens;
        pitch = clamp(pitch + e.movementY * .002 * sens, -.55, 1.1);
        lastMouse = performance.now();
    });
    addEventListener('wheel', e => { zoom = clamp(zoom + Math.sign(e.deltaY) * .1, .65, 1.8); });
    addEventListener('keydown', e => {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
            e.preventDefault();
        keys[e.code] = true;
        if (e.repeat)
            return;
        if (e.code === 'KeyF')
            toggleCar();
        if (e.code === 'KeyR')
            resetCar();
        if (e.code === 'KeyH' && state === 'drive')
            Sound.horn();
        if (e.code === 'Digit1')
            player.weapon = 'pistol';
        if (e.code === 'Digit2')
            player.weapon = 'rifle';
        if (e.code === 'KeyQ')
            player.weapon = null;
        if (e.code === 'KeyE')
            buySimit();
        if (e.code === 'KeyM')
            Sound.toggleMute();
    });
    addEventListener('keyup', e => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys)
        keys[k] = false; mouse.fire = mouse.aim = false; });
    const nearSimit = () => state === 'foot' && simitCarts.some(p => p.distanceTo(human.root.position) < 2.6);
    function buySimit() {
        if (!nearSimit() || player.money < 15 || player.health >= 100)
            return;
        player.money -= 15;
        player.health = Math.min(100, player.health + 25);
        Sound.cash();
    }
    function resetCar() {
        const c = car.chassis, f = carForward();
        c.position.y += 1.2;
        c.quaternion.setFromEuler(0, Math.atan2(f.x, f.z), 0);
        c.velocity.setZero();
        c.angularVelocity.setZero();
    }
    const doorPoint = () => carPoint(1.7, 0, 0);
    const nearCar = () => state === 'foot' && doorPoint().setY(0).distanceTo(human.root.position.clone().setY(0)) < 2.4;
    function toggleCar() {
        if (window.HOOKS?.wrecked && state === 'foot')
            return;
        if (state === 'foot' && nearCar() && Math.abs(car.speed) < 3) {
            state = 'enter';
            transition = 0;
            from.copy(human.root.position);
            fromHeading = heading;
        }
        else if (state === 'drive' && Math.abs(car.speed) < 3) {
            // Çıkış noktası duvarın içindeyse binmeye devam et
            const p = carPoint(1.8, 0, -.1);
            if (solids.some(s => p.x > s.x0 - .3 && p.x < s.x1 + .3 && p.z > s.z0 - .3 && p.z < s.z1 + .3))
                return;
            state = 'exit';
            transition = 0;
            scene.attach(human.root);
        }
    }
    const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const SEAT = V3(.38, -.42, -.22);
    function updateTransition(dt) {
        transition = Math.min(1, transition + dt / 1.5);
        const t = state === 'enter' ? transition : 1 - transition; // çıkış = binmenin tersi
        car.door.rotation.y = -1.15 * Math.min(smooth((t - .15) / .25), 1 - smooth((t - .78) / .2));
        const stand = carPoint(1.55, 0, -.1);
        stand.y = groundY(stand.x, stand.z);
        const seat = carPoint(SEAT.x, SEAT.y, SEAT.z);
        const f = carForward(), carHeading = Math.atan2(f.x, f.z);
        const walk = smooth(t / .3), slide = smooth((t - .4) / .38);
        if (state === 'enter')
            human.root.position.lerpVectors(from, stand, walk);
        else
            human.root.position.copy(stand);
        human.root.position.lerp(seat, slide);
        heading = state === 'enter' ? dampAngle(fromHeading, carHeading, 1, walk * 4) : carHeading;
        human.root.rotation.set(0, heading, 0);
        human.root.scale.setScalar(1 - .13 * slide);
        if (state === 'enter' && t < .3)
            human.animate(dt, 2, performance.now() / 1000);
        else
            human.sit(slide);
        if (transition >= 1) {
            car.door.rotation.y = 0;
            if (state === 'enter') {
                state = 'drive';
                car.group.add(human.root);
                human.root.position.copy(SEAT);
                human.root.rotation.set(0, 0, 0);
            }
            else {
                state = 'foot';
                human.sit(0);
                velY = 0;
                footSpeed = 0;
            }
        }
    }
    function updateWalk(dt, time) {
        const ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), iz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
        const moving = ix || iz;
        const combat = combatStance();
        footSpeed = damp(footSpeed, moving ? (combat ? 2.1 : keys.ShiftLeft || keys.ShiftRight ? 6.5 : 2.6) : 0, 9, dt);
        if (moving)
            moveDir = dampAngle(moveDir, yaw + Math.atan2(-ix, iz), 12, dt);
        if (combat)
            heading = dampAngle(heading, yaw, 28, dt);
        else {
            if (moving)
                heading = dampAngle(heading, yaw + Math.atan2(-ix, iz), 12, dt);
            moveDir = heading;
        }
        const p = human.root.position;
        p.x += Math.sin(moveDir) * footSpeed * dt;
        p.z += Math.cos(moveDir) * footSpeed * dt;
        const R = .35;
        for (const s of solids) { // daire-kutu çarpışması
            const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
            if (d > 0 && d < R) {
                p.x = cx + dx / d * R;
                p.z = cz + dz / d * R;
            }
        }
        const local = car.group.worldToLocal(p.clone()); // arabanın içinden geçme
        const ox = 1.3 - Math.abs(local.x), oz = 2.55 - Math.abs(local.z);
        if (ox > 0 && oz > 0 && Math.abs(local.y) < 2) {
            if (ox < oz)
                local.x += Math.sign(local.x || 1) * ox;
            else
                local.z += Math.sign(local.z || 1) * oz;
            const w = car.group.localToWorld(local);
            p.x = w.x;
            p.z = w.z;
        }
        const gy = groundY(p.x, p.z);
        velY -= 20 * dt;
        p.y += velY * dt;
        if (p.y < gy) {
            p.y = damp(p.y, gy, 25, dt);
            velY = 0;
        }
        human.root.rotation.y = heading;
        human.animate(dt, footSpeed, time);
        const stepNo = Math.floor(human.getPhase() / Math.PI);
        if (stepNo !== lastStep && footSpeed > .6)
            Sound.step(footSpeed > 4, groundY(p.x, p.z) > 0);
        lastStep = stepNo;
    }
    let moveDir = 0, lastStep = 0, aimBlend = 0, fireCooldown = 0, shotPose = 0, recoil = 0;
    const combatStance = () => state === 'foot' && !!player.weapon && (mouse.aim || mouse.fire || mouse.clicked || shotPose > 0);
    function updateCombat(dt) {
        const armed = state === 'foot' && !!player.weapon;
        for (const [name, gun] of Object.entries(human.guns))
            gun.group.visible = armed && player.weapon === name;
        fireCooldown -= dt;
        shotPose -= dt;
        crashCooldown -= dt;
        recoil = damp(recoil, 0, 10, dt);
        const combat = combatStance();
        aimBlend = damp(aimBlend, combat ? 1 : 0, 18, dt);
        if (state === 'foot' && player.weapon && aimBlend > .02)
            human.aimPose(aimBlend, pitch, recoil * 4);
        // Kısa tıklama da kaybolmasın: atış yapılana kadar 'clicked' bekler
        if (armed && (mouse.fire || mouse.clicked) && fireCooldown <= 0 && aimBlend > .75) {
            const w = WEAPONS[player.weapon];
            if (w.auto || mouse.clicked) {
                human.root.updateMatrixWorld(true);
                fireShot(mouse.aim ? 1 + recoil * 20 : 3.5);
                fireCooldown = w.rate;
                shotPose = .5;
                recoil += w.kick;
                pitch = clamp(pitch - w.kick * .3, -.55, 1.1);
                mouse.clicked = false;
            }
        }
        if (!armed)
            mouse.clicked = false;
        // Aranma seviyesi: bir süre sakin kalınca düşer
        player.calm += dt;
        if (player.calm > 12)
            player.heat = Math.max(0, player.heat - dt * .35);
        if (player.health <= 0)
            respawn();
    }
    function respawn() {
        if (player.health <= 0 && window.HOOKS?.death?.())
            return;
        if (state !== 'foot') {
            scene.attach(human.root);
            state = 'foot';
        }
        car.door.rotation.y = 0;
        human.sit(0);
        human.root.scale.setScalar(1);
        human.root.position.set(37.5, 0, 9);
        footSpeed = 0;
        velY = 0;
        heading = 0;
        yaw = 0;
        Object.assign(player, { health: 100, armor: 0, heat: 0, money: Math.max(0, player.money - 100) });
    }
    function updateDriving(dt) {
        const { vehicle, chassis } = car;
        const fwd = carForward(), right = V3(-1, 0, 0).applyQuaternion(car.group.quaternion);
        const vel = V3(chassis.velocity.x, chassis.velocity.y, chassis.velocity.z);
        car.speed = vel.dot(fwd);
        car.lateral = vel.dot(right);
        const driving = state === 'drive' && !window.HOOKS?.wrecked && (window.HOOKS?.timeScale ?? 1) === 1;
        const gas = driving && keys.KeyW, back = driving && keys.KeyS, hand = driving && keys.Space;
        const steerInput = driving ? (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) : 0;
        car.steer = damp(car.steer, steerInput * .58 / (1 + Math.abs(car.speed) * .035), 9, dt);
        let force = 0, brake = driving ? 4 : 30;
        if (gas) {
            if (car.speed < -1)
                brake = 55;
            else
                force = 4600 * clamp(1 - car.speed / (window.HOOKS?.car?.top ?? 55), 0, 1) * (window.HOOKS?.car?.power ?? 1);
        }
        if (back) {
            if (car.speed > 1) {
                brake = 55;
                force = 0;
            }
            else
                force = -2600 * clamp(1 + car.speed / 14, 0, 1);
        }
        for (let i = 0; i < 4; i++) {
            const rear = i > 1;
            // cannon-es'te bu eksen düzeninde +z'ye gitmek için motor kuvveti negatiftir
            vehicle.applyEngineForce(rear && !hand ? -force : 0, i);
            vehicle.setBrake(hand && rear ? 22 : force ? 0 : brake, i);
            vehicle.wheelInfos[i].frictionSlip = rear ? (hand ? .85 : 2.3 * (window.HOOKS?.car?.grip ?? 1)) : 2.5 * (window.HOOKS?.car?.grip ?? 1);
            if (!rear)
                vehicle.setSteeringValue(car.steer, i);
        }
        car.tailMat.emissiveIntensity = driving && (keys.Space || (keys.KeyS && car.speed > 1)) ? 4 : 1;
        const up = V3(0, 1, 0).applyQuaternion(car.group.quaternion);
        flipTime = up.y < .3 ? flipTime + dt : 0;
        if (flipTime > 2 || chassis.position.y < -5) {
            resetCar();
            flipTime = 0;
        }
    }
    function syncCar(dt) {
        car.group.position.copy(car.chassis.interpolatedPosition);
        car.group.quaternion.copy(car.chassis.interpolatedQuaternion);
        car.group.updateMatrixWorld();
        car.spin += car.speed / car.RADIUS * dt;
        car.wheels.forEach((w, i) => {
            w.pivot.position.y = -car.vehicle.wheelInfos[i].suspensionLength;
            w.pivot.rotation.y = i < 2 ? car.steer : 0;
            if (!(i > 1 && keys.Space && state === 'drive'))
                w.spin.rotation.x = car.spin;
        });
        const drifting = Math.abs(car.lateral) > 3.2 && Math.abs(car.speed) + Math.abs(car.lateral) > 7;
        if (drifting)
            for (const i of [2, 3])
                if (car.vehicle.wheelInfos[i].isInContact)
                    leaveSkid(i);
        for (const s of smoke) {
            if (s.userData.life <= 0)
                continue;
            s.userData.life -= dt * .9;
            s.position.y += dt * .8;
            s.scale.setScalar(1 + (1 - s.userData.life) * 3);
            s.material.opacity = Math.max(0, s.userData.life) * .35;
        }
        return drifting;
    }
    // Kamera ışını binaya çarpıyorsa mesafeyi kısalt
    function cameraLimit(o, dir, max) {
        let best = max;
        for (const s of solids) {
            if (s.x1 - s.x0 < 1)
                continue; // ağaç/direkleri yok say
            let t0 = 0, t1 = best, ok = true;
            for (const [p, d, lo, hi] of [[o.x, dir.x, s.x0, s.x1], [o.y, dir.y, 0, s.h], [o.z, dir.z, s.z0, s.z1]]) {
                let a = (lo - .3 - p) / (d || 1e-6), b = (hi + .3 - p) / (d || 1e-6);
                if (a > b)
                    [a, b] = [b, a];
                t0 = Math.max(t0, a);
                t1 = Math.min(t1, b);
                if (t0 > t1) {
                    ok = false;
                    break;
                }
            }
            if (ok)
                best = t0;
        }
        return Math.max(.6, best);
    }
    const camTarget = V3(37, 1.6, 9);
    let camDist = 4, aimZoom = 0;
    function updateCamera(dt) {
        const inCar = state === 'drive';
        const aiming = !inCar && state === 'foot' && mouse.aim && !!player.weapon;
        aimZoom = damp(aimZoom, aiming ? 1 : 0, 11, dt);
        const shoulder = .55 + .2 * aimZoom;
        const goal = inCar ? car.group.position.clone().add(V3(0, 1.4, 0))
            : human.root.position.clone().add(V3(-Math.cos(yaw) * shoulder, 1.6 + .08 * aimZoom, Math.sin(yaw) * shoulder)); // sağ omuz üstü
        camTarget.lerp(goal, 1 - Math.exp(-(inCar ? 30 : 16) * dt));
        if (inCar && performance.now() - lastMouse > 1400 && Math.abs(car.speed) > 2) {
            const f = carForward();
            yaw = dampAngle(yaw, Math.atan2(f.x, f.z) + (car.speed < -2 ? Math.PI : 0), 2.5, dt);
            pitch = damp(pitch, .2, 2, dt);
        }
        const dir = V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        const want = inCar ? 8 * zoom : THREE.MathUtils.lerp(3.6 * zoom, 1.6, aimZoom), limit = cameraLimit(camTarget, dir, want);
        camDist = limit < camDist ? limit : damp(camDist, limit, 5, dt);
        camera.position.copy(camTarget).addScaledVector(dir, camDist);
        camera.position.y = Math.max(camera.position.y, .4);
        camera.lookAt(camTarget);
        const fov = 62 + (inCar ? clamp(Math.abs(car.speed) * .35, 0, 18) : -20 * aimZoom);
        if (Math.abs(camera.fov - fov) > .05) {
            camera.fov = damp(camera.fov, fov, 12, dt);
            camera.updateProjectionMatrix();
        }
    }
    /* ───────────── HUD ───────────── */
    const mini = document.getElementById('minimap').getContext('2d');
    const speedo = document.getElementById('speedo'), speedEl = document.getElementById('speed');
    const driftEl = document.getElementById('drift'), promptEl = document.getElementById('prompt');
    const moneyEl = document.getElementById('money'), healthEl = document.getElementById('health'), armorEl = document.getElementById('armor');
    const crosshair = document.getElementById('crosshair'), starsEl = document.getElementById('stars');
    const stars = [...document.querySelectorAll('#stars svg')], icons = [...document.querySelectorAll('.weapon-icon')];
    const weaponName = document.getElementById('weapon-name');
    function updateStatusHud() {
        moneyEl.textContent = '₺' + String(player.money).padStart(6, '0');
        healthEl.style.width = player.health + '%';
        armorEl.style.width = player.armor + '%';
        const level = Math.ceil(player.heat - .001);
        stars.forEach((s, i) => s.classList.toggle('on', i < level));
        starsEl.classList.toggle('fading', level > 0 && player.calm > 12);
        const current = player.weapon || 'fist';
        icons.forEach(i => i.classList.toggle('hidden', i.dataset.weapon !== current));
        weaponName.textContent = { pistol: 'TABANCA', rifle: 'OTOMATİK TÜFEK', fist: 'SİLAHSIZ' }[current];
        crosshair.classList.toggle('hidden', !(state === 'foot' && mouse.aim && player.weapon));
        crosshair.style.setProperty('--gap', (5 + footSpeed * 2 + recoil * 220) + 'px');
    }
    function updateHud(drifting) {
        const inCar = state === 'drive';
        speedo.classList.toggle('hidden', !inCar);
        speedEl.textContent = Math.round(Math.abs(car.speed) * 3.6);
        driftEl.classList.toggle('on', drifting);
        updateStatusHud();
        const text = nearCar() ? 'F — Arabaya bin' : nearSimit() ? 'E — Simit al (₺15, +25 can)' : inCar && Math.abs(car.speed) < 3 ? 'F — Arabadan in' : '';
        promptEl.textContent = text;
        promptEl.classList.toggle('hidden', !text);
        const p = inCar ? car.group.position : human.root.position, k = .9;
        mini.clearRect(0, 0, 180, 180);
        mini.save();
        mini.translate(90, 90);
        mini.rotate(yaw - Math.PI);
        mini.scale(k, k);
        mini.translate(-p.x, -p.z);
        mini.fillStyle = '#25345a';
        mini.fillRect(-700, EDGE, 1400, 500);
        mini.fillStyle = '#77727f';
        mini.fillRect(-EDGE, -EDGE, EDGE * 2, EDGE * 2);
        mini.fillStyle = '#383346';
        for (let i = 0; i < N; i++)
            for (let j = 0; j < N; j++)
                mini.fillRect(roadAt(i) + ROAD / 2, roadAt(j) + ROAD / 2, BLOCK, BLOCK);
        mini.fillStyle = '#e8c07a';
        mini.beginPath();
        mini.arc(0, 0, 8, 0, 7);
        mini.fill();
        mini.fillStyle = '#ff3b50';
        mini.beginPath();
        mini.arc(car.group.position.x, car.group.position.z, 5, 0, 7);
        mini.fill();
        mini.restore();
        const f = inCar ? carForward() : null;
        mini.save();
        mini.translate(90, 90);
        mini.rotate(yaw - (f ? Math.atan2(f.x, f.z) : heading));
        mini.fillStyle = '#fff';
        mini.beginPath();
        mini.moveTo(0, -8);
        mini.lineTo(5, 6);
        mini.lineTo(-5, 6);
        mini.fill();
        mini.restore();
    }
    /* ───────────── 8) OYUN DÖNGÜSÜ ───────────── */
    const clock = new THREE.Clock();
    const near = lamps.map((l) => ({ d: 0, l })); // kare başına yeni dizi ayırmamak için
    function frame() {
        const dt = Math.min(clock.getDelta(), .05) * (window.HOOKS?.timeScale ?? 1), time = clock.elapsedTime;
        updateDriving(dt);
        world.step(1 / 60, dt, 4);
        const drifting = syncCar(dt);
        if (state === 'foot')
            updateWalk(dt, time);
        else if (state !== 'drive')
            updateTransition(dt);
        updateCombat(dt);
        updateCamera(dt);
        window.HOOKS?.camera?.(dt);
        updateEffects(dt);
        const slip = car.vehicle.wheelInfos[2].isInContact
            ? Math.max((Math.abs(car.lateral) - 2.5) / 6, keys.Space && Math.abs(car.speed) > 4 ? .8 : 0) : 0;
        Sound.drive(state === 'drive', car.speed, state === 'drive' && !!(keys.KeyW || keys.KeyS), slip);
        const focus = state === 'drive' ? car.group.position : human.root.position;
        sun.position.copy(focus).addScaledVector(sunDir, 140);
        sun.target.position.copy(focus);
        for (const n of near)
            n.d = (n.l.x - focus.x) ** 2 + (n.l.z - focus.z) ** 2;
        near.sort((a, b) => a.d - b.d);
        lampLights.forEach((light, i) => { const l = near[i].l; light.position.set(l.x + l.dx * 1.7, 5.6, l.z + l.dz * 1.7); });
        waterTex.offset.x = time * .004;
        waterTex.offset.y = time * .01;
        sky.position.copy(camera.position);
        updateHud(drifting);
        if (window.HOOKS?.render)
            window.HOOKS.render(dt);
        else
            renderer.render(scene, camera);
    }
    window.HOOKS = {};
    window.GAME = { car, toggleCar, driving: () => state === 'drive', human, damage, armed: () => combatStance(), THREE, CANNON, scene, camera, renderer, world, sun, player, solid, shootables, respawn,
        place(x, z, h) { human.root.position.set(x, CURB, z); heading = yaw = h; } };
    dispatchEvent(new Event('gta-ready'));
    renderer.setAnimationLoop(frame);
    statusEl.textContent = 'Hazır. Başla\'ya tıkla; Esc fareyi serbest bırakır.';
    startBtn.disabled = false;
})();
