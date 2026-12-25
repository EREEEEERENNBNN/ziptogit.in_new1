// Devlet Hastanesi: Galata meydanının doğu kenarında, cephesi ana caddeye bakar.
import type { GameApi } from './types';
function build({ THREE, CANNON, scene, world, solid, shootables }: GameApi): void {
  const g = new THREE.Group();
  const mat = (color: number, extra: import('three').MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...extra });
  const box = (w: number, h: number, d: number, m: import('three').Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o;
  };
  const white = mat(0xf4f1ea), steel = mat(0x8d949e, { metalness: .8, roughness: .3 });
  const glass = mat(0x8fd0e8, { transparent: true, opacity: .45, metalness: .5, roughness: .05 });
  const lit = mat(0xfff2cc, { emissive: 0xffd98a, emissiveIntensity: .8 });
  const red = mat(0xe3101f, { emissive: 0xff1020, emissiveIntensity: 2 });

  box(10, 11, 24, white, 22, 5.5, 0);
  box(10.6, .4, 24.6, steel, 22, 11.2, 0);
  for (const y of [5.2, 7.6, 9.8])
    for (let z = -10; z <= 10; z += 2.5) box(.1, 1.3, 1.6, Math.abs(z) % 5 ? glass : lit, 27.06, y, z);
  // cam giriş kapıları ve saçak
  for (const z of [-1.15, 1.15]) {
    box(.12, 3, 2.2, glass, 27.1, 1.6, z);
    box(.18, 3, .1, steel, 27.15, 1.6, z * .08);
  }
  box(2.6, .25, 8, white, 28.2, 3.4, 0);
  for (const z of [-3.6, 3.6]) box(.18, 3.3, .18, steel, 29.3, 1.7, z);

  // ışıklı tabela
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const t = c.getContext('2d')!;
  t.fillStyle = '#b50d1b'; t.fillRect(0, 0, 1024, 128);
  t.fillStyle = '#fff'; t.font = 'bold 48px sans-serif'; t.textAlign = 'center'; t.textBaseline = 'middle';
  t.fillText('İSTANBUL DEVLET HASTANESİ - ACİL SERVİS', 512, 66, 990);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .7 }));
  sign.position.set(27.2, 4.3, 0); sign.rotation.y = Math.PI / 2; g.add(sign);

  // kırmızı hilal ve haç
  const moon = new THREE.Shape();
  moon.absarc(0, 0, 1, .6, Math.PI * 2 - .6, false);
  moon.absarc(.45, 0, .8, Math.PI * 2 - .85, .85, true);
  const crescent = new THREE.Mesh(new THREE.ShapeGeometry(moon), red);
  crescent.position.set(27.15, 13, -1.6); crescent.rotation.y = Math.PI / 2; g.add(crescent);
  box(.2, 1.8, .55, red, 27.1, 13, 1.6); box(.2, .55, 1.8, red, 27.1, 13, 1.6);

  scene.add(g); shootables.push(g);
  solid(22, 0, 10, 24, 11);
  const body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(5, 5.5, 12)) });
  body.position.set(22, 5.5, 0); world.addBody(body);
}
window.GAME ? build(window.GAME) : addEventListener('gta-ready', () => build(window.GAME!), { once: true });
