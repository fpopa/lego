/**
 * The big picture: draws a build on a canvas and lets the user turn it. While the view moves, each
 * frame is a rough picture made in the time there is. When it stands still, the picture gets better
 * for a moment, until it is as good as one from `npm run render`, and then drawing stops.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PlacedPart } from '../format/build.ts';
import { buildScene, type BuildScene, type Marking, type PartStore } from '../render/scene.ts';
import { FOV, Studio, type Area, type Backdrop } from '../render/studio.ts';
import type { View } from '../render/views.ts';
import { between, isSame, poseOf, type Orbit } from './camera.ts';
import { shiftAt } from './moves.ts';
import { quickPictures } from './samples.ts';

/** Quick pictures averaged into a finished one, as `npm run render` does. */
const FINISHED = quickPictures(192);
/** What a frame may take while the view moves, in milliseconds, out of the 16.7 that 60 a second allow. */
const FRAME_BUDGET = 10;
/** The most quick pictures in a moving frame. More would not show. */
const MOVING_SAMPLES = 6;
/** Until this long after the last movement, more is expected. */
const SETTLE = 140;
const TRAVEL_TIME = 550;
/** How long new pieces stand off before they go in, and how long that takes. */
const STAND_TIME = 700;
const MOVE_TIME = 900;

export interface Showing extends Marking {
  /** Names of new items to draw through what hides them. */
  readonly through: ReadonlySet<string>;
  /** Whether new pieces get a line around them. */
  readonly outlines: boolean;
}

const NOTHING_NEW: Showing = { itemOf: () => undefined, through: new Set(), outlines: false };
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Stage {
  readonly #canvas: HTMLCanvasElement;
  readonly #store: PartStore;
  readonly #studio: Studio;
  readonly #camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);
  readonly #controls: OrbitControls;
  #scene: BuildScene | undefined;
  #home: Orbit | undefined;
  #travel: { from: Orbit; to: Orbit; start: number } | undefined;
  /** When the new pieces start to go in. */
  #going: number | undefined;
  /** In CSS pixels. */
  #size = { width: 1, height: 1 };
  #area: Area = { x: 0, y: 0, width: 1, height: 1 };
  /** Pixels of the picture per CSS pixel, now. */
  #scale = 0;
  /** Milliseconds one quick picture takes at full size. A guess until the first one is timed. */
  #cost = 5;
  #timed = false;
  #lastMove = -Infinity;
  #lastFrame = 0;
  #moved = false;
  #samples = 0;
  #frame = 0;
  /** For each frame drawn while moving, how long after the one before. For measuring. */
  readonly intervals: number[] = [];

  constructor(canvas: HTMLCanvasElement, store: PartStore) {
    this.#canvas = canvas;
    this.#store = store;
    this.#studio = new Studio(canvas);
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.enableDamping = true;
    this.#controls.dampingFactor = 0.14;
    this.#controls.zoomToCursor = true;
    this.#controls.minPolarAngle = 0.02;
    this.#controls.maxPolarAngle = Math.PI - 0.02;
    this.#controls.addEventListener('start', () => (this.#travel = undefined));
    this.#controls.addEventListener('change', () => this.#touch());
  }

  /** The area is where the build goes; the rest of the canvas may lie under other things. */
  resize(width: number, height: number, area: Area): void {
    this.#size = { width, height };
    this.#area = area;
    this.#camera.aspect = area.width / area.height;
    this.#camera.setViewOffset(area.width, area.height, -area.x, -area.y, width, height);
    this.#setScale(this.#fullScale);
    this.#refine();
  }

  get aspect(): number {
    return this.#area.width / this.#area.height;
  }

  set backdrop(backdrop: Backdrop) {
    this.#studio.backdrop = backdrop;
  }

  /**
   * `home` is where the camera goes, and where `reset` brings it back to. `travel`: it moves there.
   * `play`: new pieces that have a move are seen going in. Without it they are in place.
   */
  show(pieces: readonly PlacedPart[], showing: Showing | undefined, home: Orbit, { travel, play }: { travel: boolean; play: boolean }): void {
    const old = this.#scene;
    const { through, outlines, ...marking } = showing ?? NOTHING_NEW;
    this.#scene = buildScene(pieces, this.#store, marking);
    this.#scene.showThrough(through);
    this.#studio.outlines = outlines;
    this.#studio.show(this.#scene);
    old?.dispose();
    this.#timed = false;
    this.#controls.minDistance = Math.min(60, home.distance * 0.2);
    this.#controls.maxDistance = home.distance * 4;
    this.#home = home;
    if (travel && !isSame(this.orbit, home)) this.reset();
    else this.#place(home);
    this.#going = undefined;
    if (play) this.playMoves();
    this.#refine();
  }

  /** Shows once more how the new pieces go in. Nothing moves for those who asked their system for less motion. */
  playMoves(): void {
    if (!this.#scene || this.#scene.movers.length === 0 || calm()) return;
    this.#going = performance.now() + STAND_TIME + (this.#travel ? TRAVEL_TIME : 0);
    this.#shift(0);
    this.#wake();
  }

  /** Puts the new pieces somewhere on their way in, from 0, standing off, to 1, in place. */
  #shift(share: number): void {
    for (const { group, move } of this.#scene!.movers) group.position.set(...shiftAt(move.from, share));
    this.#touch();
  }

  /** The share of each new item that can be seen from a side. */
  visibleShares(pieces: readonly PlacedPart[], marking: Marking, view: View): number[] {
    const scene = buildScene(pieces, this.#store, marking);
    const shares = this.#studio.visibleShares(scene, view);
    scene.dispose();
    return shares;
  }

  reset(): void {
    if (!this.#home) return;
    if (calm()) this.#place(this.#home);
    else this.#travel = { from: this.orbit, to: this.#home, start: performance.now() };
    this.#wake();
  }

  /** Below 1 comes closer. */
  zoom(factor: number): void {
    const from = this.orbit;
    const distance = Math.min(this.#controls.maxDistance, Math.max(this.#controls.minDistance, from.distance * factor));
    this.#travel = { from, to: { ...from, distance }, start: performance.now() - TRAVEL_TIME / 2 };
    this.#wake();
  }

  /** For turning with the keyboard. Degrees. */
  turn(azimuth: number, elevation: number): void {
    const from = this.orbit;
    const to = { ...from, azimuth: from.azimuth + azimuth, elevation: Math.min(88, Math.max(-88, from.elevation + elevation)) };
    this.#travel = { from, to, start: performance.now() - TRAVEL_TIME / 2 };
    this.#wake();
  }

  /** True when the picture is finished and nothing moves. */
  get finished(): boolean {
    return this.#scene !== undefined && this.#frame === 0;
  }

  /** True while new pieces are on their way in, or stand off before that. */
  get plays(): boolean {
    return this.#going !== undefined;
  }

  /** True while the camera is on its way by itself. */
  get travels(): boolean {
    return this.#travel !== undefined;
  }

  /** Where the camera is now. */
  get orbit(): Orbit {
    const { x, y, z } = this.#controls.target;
    return {
      azimuth: (this.#controls.getAzimuthalAngle() * 180) / Math.PI,
      elevation: 90 - (this.#controls.getPolarAngle() * 180) / Math.PI,
      distance: this.#controls.getDistance(),
      target: [x, y, z],
    };
  }

  #place(orbit: Orbit): void {
    this.#travel = undefined;
    this.#controls.target.set(...orbit.target);
    this.#camera.position.set(...poseOf(orbit).position);
    this.#controls.update();
    this.#touch();
    // One jump is not a movement: the picture may be made well at once.
    this.#lastMove = -Infinity;
  }

  #touch(): void {
    this.#moved = true;
    this.#lastMove = performance.now();
    this.#wake();
  }

  /** Starts the picture over. */
  #refine(): void {
    this.#samples = 0;
    this.#studio.restart();
    this.#wake();
  }

  #wake(): void {
    if (this.#frame === 0) this.#frame = requestAnimationFrame((now) => this.#draw(now));
  }

  /** More than two pixels per CSS pixel cannot be told apart, and cost a lot. */
  get #fullScale(): number {
    return Math.min(2, devicePixelRatio);
  }

  #setScale(scale: number): void {
    this.#scale = scale;
    // On a phone the build is small, and so are its lines.
    this.#studio.markWidth = (Math.min(this.#area.width, this.#area.height) < 480 ? 1.8 : 2.6) * scale;
    const px = (v: number): number => Math.max(1, Math.round(v * scale));
    const { x, y, width, height } = this.#area;
    this.#studio.resize(px(this.#size.width), px(this.#size.height), { x: x * scale, y: y * scale, width: width * scale, height: height * scale });
  }

  #draw(now: number): void {
    this.#frame = 0;
    if (!this.#scene) return;
    if (this.#travel) {
      const { from, to, start } = this.#travel;
      const t = Math.min(1, Math.max(0, (performance.now() - start) / TRAVEL_TIME));
      const orbit = between(from, to, t * t * (3 - 2 * t));
      const travel = this.#travel;
      this.#place(orbit);
      this.#lastMove = performance.now();
      if (t < 1) this.#travel = travel;
    }
    if (this.#going !== undefined) {
      const t = Math.min(1, Math.max(0, (performance.now() - this.#going) / MOVE_TIME));
      this.#shift(t * t * (3 - 2 * t));
      if (t === 1) this.#going = undefined;
    }
    // Goes on turning for a moment after the hand has let go.
    this.#controls.update();

    const settling = performance.now() - this.#lastMove < SETTLE;
    if (this.#moved && settling) this.#drawMoving(now);
    else if (!settling) this.#drawStill();
    this.#lastFrame = now;
    if (settling || this.#samples < this.#studio.samplesFor(FINISHED)) this.#wake();
  }

  #aim(): void {
    const orbit = this.orbit;
    this.#studio.look(orbit, poseOf(orbit));
    this.#moved = false;
    this.#samples = 0;
  }

  #drawMoving(now: number): void {
    const interval = now - this.#lastFrame;
    if (interval < 250) {
      this.intervals.push(interval);
      // Slower than the timing said: believe the clock.
      if (interval > 25) this.#cost *= 1.2;
    }
    // Fewer pixels first when time is short: in motion, sharpness is missed least.
    const full = this.#fullScale;
    let scale = full;
    const cost = (): number => this.#cost * (0.35 + 0.65 * (scale / full) ** 2);
    while (scale > 1 && cost() * 3 > FRAME_BUDGET) scale = Math.max(1, scale - 0.25);
    if (scale !== this.#scale) this.#setScale(scale);
    this.#aim();
    const samples = Math.min(MOVING_SAMPLES, Math.max(1, Math.floor(FRAME_BUDGET / cost())));
    for (let i = 0; i < samples; i++) this.#studio.sample({ plain: true });
    this.#studio.present();
  }

  #drawStill(): void {
    if (this.#scale !== this.#fullScale) this.#setScale(this.#fullScale);
    if (this.#moved || this.#samples === 0) this.#aim();
    const total = this.#studio.samplesFor(FINISHED);
    const each = FINISHED / total;
    // The first frames are kept back until they are better than the rough one on screen.
    const least = this.#samples === 0 ? Math.ceil(6 / each) : 1;
    const samples = Math.min(total - this.#samples, Math.max(least, Math.floor(FRAME_BUDGET / (this.#cost * each))));
    const time = !this.#timed && this.#samples > 0;
    if (time) this.#studio.finish();
    const start = performance.now();
    for (let i = 0; i < samples; i++) this.#studio.sample();
    if (time) {
      this.#studio.finish();
      this.#cost = (performance.now() - start) / (samples * each);
      this.#timed = true;
    }
    this.#samples += samples;
    this.#studio.present();
  }
}
