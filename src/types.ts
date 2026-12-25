import type * as Three from 'three';
import type * as Cannon from 'cannon-es';

export interface Player { money: number; health: number; armor: number; weapon: 'pistol' | 'rifle' | null; heat: number; calm: number; }
export interface Car { group: Three.Group; chassis: Cannon.Body; speed: number; }
export interface GameApi {
  THREE: typeof Three; CANNON: typeof Cannon;
  scene: Three.Scene; camera: Three.PerspectiveCamera; renderer: Three.WebGLRenderer;
  world: Cannon.World; sun: Three.DirectionalLight; player: Player; car: Car;
  human: { root: Three.Object3D }; shootables: Three.Object3D[];
  solid(x: number, z: number, w: number, d: number, h: number): void;
  respawn(): void; place(x: number, z: number, heading: number): void;
  driving(): boolean; armed(): boolean; damage(amount: number): void; toggleCar(): void;
}
export interface Hooks {
  shot?: () => void; death?: () => boolean; render?: (dt: number) => void; camera?: (dt: number) => void;
  car?: { power: number; top: number; grip: number; }; timeScale?: number; wrecked?: boolean;
}
declare global { interface Window { GAME?: GameApi; HOOKS: Hooks; boom?: () => void; } }
