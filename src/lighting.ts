import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import type { GameApi } from './types';
const DAY = 240; // tam gün-gece döngüsü (saniye)

function setup({ THREE, scene, camera, renderer, sun }: GameApi): void {
  scene.fog = new THREE.FogExp2(0x8a5567, .0028);
  const size = new THREE.Vector2(innerWidth, innerHeight);
  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(size, .4, .5, .85);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  addEventListener('resize', () => composer.setSize(innerWidth, innerHeight));

  const dusk = new THREE.Color(0x8a5567), night = new THREE.Color(0x101631);
  let time = 0;
  window.HOOKS.render = (dt: number) => {
    time += dt;
    const n = (1 - Math.cos(time / DAY * Math.PI * 2)) / 2; // 0: gün batımı, 1: gece
    sun.intensity = THREE.MathUtils.lerp(2.4, .35, n);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.1, .65, n);
    scene.fog.color.lerpColors(dusk, night, n);
    bloom.strength = THREE.MathUtils.lerp(.3, .85, n);
    composer.render();
  };
}
window.GAME ? setup(window.GAME) : addEventListener('gta-ready', () => setup(window.GAME!), { once: true });
