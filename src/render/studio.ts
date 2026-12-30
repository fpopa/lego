/**
 * Photographs a build. One picture is the average of many quick ones, each with the lights and the
 * pixel grid moved a little: that gives soft shadows, darker corners and smooth lines, all real.
 * The app can show the average as it grows: call `sample` once per frame, and `restart` on a change.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { backdrop, fillLight, marking, shadowFloor, throughPlastic } from './materials.ts';
import { LAYERS, type BuildScene, type TransparentShadow } from './scene.ts';
import { visibleShares } from './sight.ts';
import { FOV } from './lens.ts';
import { frame, type CameraPose, type View } from './views.ts';
import { dot } from '../transform.ts';

export { FOV };
/** Light from all around: from above, and reflected from below. */
const SKY = 0.72;
const GROUND = 0.44;
/** The main lamp: how strong, how large (radius over distance), and where, relative to the camera. */
const KEY = 0.56;
const KEY_SIZE = 0.16;
const KEY_AZIMUTH = -42;
const KEY_ELEVATION = 52;
/** Lights of the surroundings in each sample. */
const DOME_LIGHTS = 4;
/** In a plain sample, this share of the surroundings' light comes from everywhere at once, without shadows. */
const PLAIN_FILL = 0.6;
/** How far transparent plastic shifts what is behind it, in LDU. */
const BEND = 5;
/** Edges of transparent parts that lie behind another transparent surface are this faint. */
const INNER_EDGES = 0.3;
/** The line around marked pieces. */
const MARK = '#ff4d00';
const RED_GREEN_BLUE = ['#ff0000', '#00ff00', '#0000ff'] as const;

export interface Backdrop {
  readonly middle: string;
  readonly rim: string;
}
export const STUDIO_BACKDROP: Backdrop = { middle: '#f4f5f7', rim: '#d9dde3' };

/** A part of the canvas, in its pixels, from the top left. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StudioOptions {
  /** Small pictures need less detail in their shadows. Pixels, for the main lamp. */
  readonly shadowMap?: number;
  readonly floor?: boolean;
}

export class Studio {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);
  readonly #key: THREE.DirectionalLight;
  readonly #dome: readonly THREE.DirectionalLight[];
  readonly #floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowFloor());
  readonly #backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdrop(STUDIO_BACKDROP));
  readonly #depth = new THREE.DepthTexture(1, 1);
  /** The solid parts of one quick picture. All its passes share one depth buffer. */
  readonly #solid = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: this.#depth });
  readonly #optics = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: this.#depth, count: 2 });
  readonly #whole = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: this.#depth });
  readonly #through = new FullScreenQuad(throughPlastic(this.#solid.texture, this.#optics.textures[0]!, this.#optics.textures[1]!));
  readonly #sum = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false });
  readonly #add = new FullScreenQuad(
    new THREE.MeshBasicMaterial({ map: this.#solid.texture, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, transparent: true, toneMapped: false }),
  );
  /** Where new pieces can be seen: each of the four kinds of `tellApart` in a channel of its own. */
  readonly #mask = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  /** Red: pieces drawn through what hides them. Green: arrows, and blue: faint ones. */
  readonly #hints = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false });
  readonly #draws = {
    hides: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }),
    seen: marking('color = vec4( equal( vec4( mark.r ), vec4( 0.0, 1.0, 2.0, 3.0 ) ) );'),
    through: marking('if ( mark.g < 0.5 ) discard; color = vec4( 1.0, 0.0, 0.0, 0.0 );', { through: true }),
  };
  readonly #develop = new FullScreenQuad(developMaterial(this.#sum.texture, this.#mask.texture, this.#hints.texture));
  /** Whether new pieces get a line around them. Arrows are drawn in any case. */
  outlines = true;
  /** Width of the line around marked pieces, in pixels. */
  markWidth = 3;
  #build: BuildScene | undefined;
  #view: View = { azimuth: 0, elevation: 0 };
  #pose: CameraPose | undefined;
  #area: Area = { x: 0, y: 0, width: 1, height: 1 };
  #count = 0;
  #fades = false;

  constructor(canvas: HTMLCanvasElement, { shadowMap = 2048, floor = true }: StudioOptions = {}) {
    this.#key = lamp(shadowMap);
    this.#dome = Array.from({ length: DOME_LIGHTS }, () => lamp(shadowMap / 2));
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = THREE.BasicShadowMap;
    this.#renderer.autoClear = false;
    // Once for each quick picture, not for each of its passes.
    this.#renderer.shadowMap.autoUpdate = false;
    this.#scene.environment = surroundings(this.#renderer);
    this.#floor.visible = floor;
    this.#floor.receiveShadow = true;
    this.#floor.renderOrder = 1;
    this.#backdrop.renderOrder = -1;
    this.#backdrop.frustumCulled = false;
    this.#scene.add(this.#backdrop, this.#floor);
    for (const light of [this.#key, ...this.#dome]) {
      light.layers.enableAll();
      this.#scene.add(light, light.target);
    }
  }

  show(build: BuildScene): void {
    if (this.#build) this.#scene.remove(this.#build.object);
    this.#build = build;
    this.#scene.add(build.object);
    this.#floor.scale.setScalar(build.radius * 60);
    this.#floor.position.y = build.floor;
    this.restart();
  }

  /** From a side, as close as shows everything; or from exactly there, with the light as for that side. */
  look(view: View, pose?: CameraPose): void {
    this.#view = view;
    this.#pose = pose;
    this.restart();
  }

  /** The view is centered in `area` and fills it. The rest of the canvas shows what lies around it. */
  resize(width: number, height: number, area: Area = { x: 0, y: 0, width, height }): void {
    this.#area = area;
    const { width: w, height: h } = this.#solid;
    if (w !== width || h !== height) {
      this.#renderer.setSize(width, height, false);
      for (const target of [this.#solid, this.#optics, this.#whole, this.#sum, this.#mask, this.#hints]) target.setSize(width, height);
    }
    this.restart();
  }

  set backdrop({ middle, rim }: Backdrop) {
    const { uniforms } = this.#backdrop.material as THREE.ShaderMaterial;
    uniforms['middle']!.value.set(middle);
    uniforms['rim']!.value.set(rim);
    this.restart();
  }

  /**
   * For a picture that stands on a page of this color: the backdrop is exactly that, and so is the
   * floor at the edges of the picture. Nothing shows where the picture ends.
   */
  set page(color: string) {
    this.backdrop = { middle: color, rim: color };
    this.#fades = true;
  }

  /** For each new item of a build, the share of it that the other pieces leave in view. */
  visibleShares(build: BuildScene, view: View): number[] {
    return visibleShares(this.#renderer, build, view);
  }

  /** Waits until everything asked for is drawn, so that it can be timed. */
  finish(): void {
    // It has to be the sum: Chrome on a Mac waits only for what was drawn on the target that is read.
    this.#renderer.readRenderTargetPixels(this.#sum, 0, 0, 1, 1, new Float32Array(4));
  }

  restart(): void {
    this.#count = 0;
  }

  /**
   * How many samples make a picture as good as `quickPictures` averaged. Transparent parts cast
   * colored shadows, and a shadow is all or nothing. So with such parts one sample is three quick
   * pictures, the same but for red, green and blue light: a red brick blocks its share of the green.
   */
  samplesFor(quickPictures: number): number {
    return this.#build && this.#build.transparentShadows.length > 0 ? Math.ceil(quickPictures / 3) : quickPictures;
  }

  /**
   * Adds one more sample to the average. A `plain` one is a single quick picture also when there are
   * transparent parts, whose shadows are then grey, and has softer light: for frames that pass in a
   * moment. Don't mix the two in one picture.
   */
  sample({ plain = false } = {}): void {
    const build = this.#build;
    if (!build) throw new Error('Nothing to photograph: call show first');
    if (this.#count === 0) this.#start(build);
    const i = this.#count++;
    // For every sample: another studio with other sizes may share the lines, and draw in between.
    const { width, height } = this.#solid;
    for (const lines of [build.lines.solid, build.lines.transparent]) {
      lines.uniforms['size']!.value.set(width, height);
      lines.uniforms['width']!.value = Math.max(0.8, Math.min(width, height) / 900);
    }
    const domeShare = plain ? 1 - PLAIN_FILL : 1;
    // What a surface gets from all around where nothing is in the way, less what is usually hidden.
    fillLight.value = plain ? ((PLAIN_FILL * (SKY + GROUND)) / 2) * 0.6 : 0;
    this.#point(halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5);
    const key = keyDirection(this.#view, i);
    this.#aim(this.#key, key, KEY * Math.PI, build);
    // What the floor receives where nothing is in the way, so that it is invisible there.
    let fullLight = Math.max(0, key.y) * KEY;
    this.#dome.forEach((light, k) => {
      const { direction, light: strength } = domeSample(i * DOME_LIGHTS + k);
      this.#aim(light, direction, strength * domeShare, build);
      fullLight += (Math.max(0, direction.y) * strength * domeShare) / Math.PI;
    });
    const floor = (this.#floor.material as ReturnType<typeof shadowFloor>).userData;
    floor.fullLight.value = fullLight;
    if (this.#fades) floor.fadeOver.value.set(width, height);

    this.#renderer.setRenderTarget(this.#sum);
    if (i === 0) this.#renderer.clear();
    const shadows = build.transparentShadows;
    const cast = (passes: (each: TransparentShadow) => number): void =>
      shadows.forEach((each, k) => {
        each.mesh.castShadow = (halton(i + 1, 11) + k * 0.6180339887498949) % 1 > passes(each);
      });
    if (shadows.length === 0 || plain) {
      cast(({ passes }) => (passes[0] + passes[1] + passes[2]) / 3);
      this.#quickPicture(build, '#ffffff');
      return;
    }
    RED_GREEN_BLUE.forEach((color, channel) => {
      cast(({ passes }) => passes[channel]!);
      this.#quickPicture(build, color);
    });
  }

  #quickPicture(build: BuildScene, light: THREE.ColorRepresentation): void {
    const lamps = [this.#key, ...this.#dome];
    for (const lamp of lamps) lamp.color.set(light);
    this.#renderer.shadowMap.needsUpdate = true;
    this.#pass(this.#solid, LAYERS.solid, 'all');
    const seeThrough = build.transparentShadows.length > 0;
    if (seeThrough) this.#drawTransparent(build);

    const add = this.#add.material as THREE.MeshBasicMaterial;
    add.map = (seeThrough ? this.#whole : this.#solid).texture;
    // Keeps only this light's part of what is not lit, such as the backdrop.
    add.color.set(light);
    this.#renderer.setRenderTarget(this.#sum);
    this.#add.render(this.#renderer);
    this.#renderer.setRenderTarget(null);
  }

  /** Puts the transparent parts over the picture of the solid ones, as the rest of the quick picture. */
  #drawTransparent(build: BuildScene): void {
    this.#pass(this.#optics, LAYERS.optics, 'color');
    this.#renderer.setRenderTarget(this.#whole);
    this.#through.render(this.#renderer);
    const strength = build.lines.transparent.uniforms['strength']!;
    strength.value = INNER_EDGES;
    this.#pass(this.#whole, LAYERS.edges);
    // From here on only the nearest transparent surfaces are drawn on. What lies deeper is seen
    // through them, and full reflections from there would add up to a haze.
    this.#pass(this.#whole, LAYERS.depth);
    this.#pass(this.#whole, LAYERS.gloss);
    strength.value = 1 - INNER_EDGES;
    this.#pass(this.#whole, LAYERS.edges);
  }

  #pass(target: THREE.WebGLRenderTarget, layers: number | readonly number[], clear?: 'all' | 'color'): void {
    this.#renderer.setRenderTarget(target);
    if (clear) {
      this.#renderer.setClearColor(0, 0);
      this.#renderer.clear(true, clear === 'all', false);
    }
    this.#camera.layers.disableAll();
    for (const layer of [layers].flat()) this.#camera.layers.enable(layer);
    this.#renderer.render(this.#scene, this.#camera);
  }

  /** Puts the average so far on the canvas. */
  present(): void {
    (this.#develop.material as THREE.ShaderMaterial).uniforms['count']!.value = this.#count;
    this.#renderer.setRenderTarget(null);
    this.#develop.render(this.#renderer);
  }

  #start(build: BuildScene): void {
    const { width, height } = this.#solid;
    const area = this.#area;
    const aspect = area.width / area.height;
    const pose = this.#pose ?? frame(build.corners, this.#view, FOV, aspect);
    const distance = new THREE.Vector3(...pose.position).distanceTo(build.center);
    this.#camera.aspect = aspect;
    // Close to a large build, nothing is nearer than its nearest corner. Too small a number, and edge lines come through walls.
    const nearest = build.corners.reduce((least, c) => Math.min(least, dot(pose.position, pose.back) - dot(c, pose.back)), Infinity);
    this.#camera.near = Math.max(1, distance - build.radius * 1.5, 0.5 * nearest);
    this.#camera.far = distance + build.radius * 60;
    this.#camera.position.set(...pose.position);
    this.#camera.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(...pose.right), new THREE.Vector3(...pose.up), new THREE.Vector3(...pose.back)),
    );

    // Half the area's height is 1 in the area's own measure, and this many LDU at the build.
    const reach = BEND / (2 * distance * Math.tan((FOV * Math.PI) / 360));
    (this.#through.material as THREE.ShaderMaterial).uniforms['reach']!.value.set((reach * area.height) / width, (reach * area.height) / height);
    (this.#backdrop.material as THREE.ShaderMaterial).uniforms['aspect']!.value = width / height;
    this.#drawMask(build);
  }

  /** Points the camera at the area, moved by a part of a pixel. */
  #point(right: number, down: number): void {
    const { width, height } = this.#solid;
    const area = this.#area;
    this.#camera.setViewOffset(area.width, area.height, right - area.x, down - area.y, width, height);
  }

  #drawMask({ object, marked, movers, newItems }: BuildScene): void {
    const { uniforms } = this.#develop.material as THREE.ShaderMaterial;
    const { width, height } = this.#solid;
    const outlines = this.outlines && newItems.length > 0;
    uniforms['mark']!.value = outlines || movers.length > 0 ? this.markWidth : 0;
    uniforms['pixel']!.value.set(1 / width, 1 / height);
    if (uniforms['mark']!.value === 0) return;
    this.#point(0, 0);
    this.#backdrop.visible = false;
    const floor = this.#floor.visible;
    this.#floor.visible = false;
    // Transparent pieces are in the solid layer with what casts their shadows. Here it hides things:
    // a line around what shows through a window looks as if it were on the window.
    marked.visible = false;
    this.#scene.overrideMaterial = this.#draws.hides;
    this.#pass(this.#mask, LAYERS.solid, 'all');
    const others = object.children.filter((o) => o !== marked && o.visible);
    marked.visible = true;
    for (const o of others) o.visible = false;
    if (outlines) {
      this.#scene.overrideMaterial = this.#draws.seen;
      this.#pass(this.#mask, [LAYERS.solid, LAYERS.depth]);
    }
    this.#scene.overrideMaterial = this.#draws.through;
    this.#pass(this.#hints, outlines ? [LAYERS.solid, LAYERS.depth] : [], 'color');
    this.#scene.overrideMaterial = null;
    this.#pass(this.#hints, LAYERS.arrows);
    for (const o of others) o.visible = true;
    this.#backdrop.visible = true;
    this.#floor.visible = floor;
  }

  #aim(light: THREE.DirectionalLight, direction: THREE.Vector3, intensity: number, build: BuildScene): void {
    const r = build.radius * 1.02;
    light.target.position.copy(build.center);
    light.position.copy(build.center).addScaledVector(direction, r * 2);
    light.intensity = intensity;
    const camera = light.shadow.camera;
    camera.left = camera.bottom = -r;
    camera.right = camera.top = r;
    camera.near = r * 0.9;
    // Far enough to reach the floor behind the build.
    camera.far = r * 12;
    camera.updateProjectionMatrix();
    const texel = (2 * r) / light.shadow.mapSize.x;
    light.shadow.normalBias = texel * 1.5;
    light.shadow.bias = -0.0002;
  }
}

function lamp(mapSize: number): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight('white', 1);
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  return light;
}

/** Spreads points evenly: the i-th of the sequence, between 0 and 1. */
function halton(i: number, base: number): number {
  let [f, r] = [1, 0];
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base);
  return r;
}

function keyDirection(view: View, i: number): THREE.Vector3 {
  const [az, el] = [view.azimuth + KEY_AZIMUTH, KEY_ELEVATION].map((d) => (d * Math.PI) / 180) as [number, number];
  const middle = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const across = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
  const upward = new THREE.Vector3().crossVectors(middle, across);
  const [r, turn] = [Math.sqrt(halton(i + 1, 5)) * KEY_SIZE, halton(i + 1, 7) * 2 * Math.PI];
  return middle.addScaledVector(across, r * Math.cos(turn)).addScaledVector(upward, r * Math.sin(turn)).normalize();
}

/** The i-th of a row of directions spread evenly over the sphere, with that direction's share of the light. */
function domeSample(i: number): { direction: THREE.Vector3; light: number } {
  // Taken in a scattered order, so that the average looks right early on.
  const k = (i * 0.6180339887498949) % 1;
  const y = 1 - 2 * k;
  const turn = 2 * Math.PI * ((i + 0.5) * 0.7548776662466927);
  const r = Math.sqrt(1 - y * y);
  const brightness = GROUND + (SKY - GROUND) * (y * 0.5 + 0.5);
  return { direction: new THREE.Vector3(r * Math.cos(turn), y, r * Math.sin(turn)), light: (brightness * 4 * Math.PI) / DOME_LIGHTS };
}

/** What glossy surfaces mirror: a pale room with large soft lamps. */
function surroundings(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  const panel = (brightness: number, width: number, height: number, at: [number, number, number]): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.material.color.setScalar(brightness);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  room.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'varying vec3 vAt; void main() { gl_FragColor = vec4( vec3( mix( 0.05, 0.28, smoothstep( -0.6, 0.9, normalize( vAt ).y ) ) ), 1.0 ); }',
      }),
    ),
  );
  panel(3.2, 9, 6, [-7, 8, 6]);
  panel(2, 5, 9, [10, 4, 4]);
  panel(1.5, 10, 4, [0, 6, -11]);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.03);
  maker.dispose();
  return texture;
}

/** Divides the sum, softens only what is brighter than paper, draws the marks and writes screen colors. */
function developMaterial(sum: THREE.Texture, mask: THREE.Texture, hints: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      sum: { value: sum },
      count: { value: 1 },
      mask: { value: mask },
      hints: { value: hints },
      /** Width of the line around new pieces, in pixels. 0: there is nothing to mark. */
      mark: { value: 0 },
      markColor: { value: new THREE.Color(MARK) },
      pixel: { value: new THREE.Vector2() },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D sum;
      uniform float count;
      uniform sampler2D mask;
      uniform sampler2D hints;
      uniform float mark;
      uniform vec3 markColor;
      uniform vec2 pixel;
      varying vec2 vUv;
      float most( vec4 v ) { return max( max( v.r, v.g ), max( v.b, v.a ) ); }
      void main() {
        vec3 c = texture2D( sum, vUv ).rgb / count;
        float peak = max( c.r, max( c.g, c.b ) );
        const float knee = 0.88;
        if ( peak > knee ) {
          float soft = knee + ( 1.0 - knee ) * ( 1.0 - exp( -( peak - knee ) / ( 1.0 - knee ) ) );
          c = mix( c * soft / peak, vec3( soft ), 0.15 * ( 1.0 - soft / peak ) );
        }
        if ( mark > 0.0 ) {
          // The most of each mask within a third of the line's width, all of it, and the pale rim's.
          vec4 thin = vec4( 0.0 ), line = vec4( 0.0 ), wide = vec4( 0.0 );
          vec2 hintLine = vec2( 0.0 ), hintWide = vec2( 0.0 );
          for ( int i = 0; i < 24; i ++ ) {
            float turn = float( i ) * 0.2617993878;
            vec2 way = vec2( cos( turn ), sin( turn ) ) * pixel * mark;
            vec4 a = texture2D( mask, vUv + way * 0.4 ), b = texture2D( mask, vUv + way );
            thin = max( thin, a );
            line = max( line, max( a, b ) );
            wide = max( wide, texture2D( mask, vUv + way * 1.7 ) );
            hintLine = max( hintLine, max( texture2D( hints, vUv + way * 0.5 ).rg, texture2D( hints, vUv + way ).rg ) );
            hintWide = max( hintWide, texture2D( hints, vUv + way * 1.7 ).rg );
          }
          vec4 here = texture2D( mask, vUv );
          vec3 hint = texture2D( hints, vUv ).rgb;
          float inside = most( here );
          float around = most( line ) * ( 1.0 - inside );
          // A pale rim keeps the line apart from pieces of a like color.
          float rim = most( wide ) * ( 1.0 - inside );
          // Where another piece hides a new one: a tint, and a line that is not as strong.
          float covered = 1.0 - max( rim, inside );
          c = mix( c, markColor, 0.2 * hint.r * covered );
          c = mix( c, markColor, 0.7 * hintLine.r * ( 1.0 - hint.r ) * covered );
          c = mix( c, vec3( 1.0 ), 0.75 * rim * ( 1.0 - around ) );
          c = mix( c, markColor, around );
          // Between two new pieces that meet: thinner, half on each.
          c = mix( c, markColor, most( thin * ( 1.0 - here ) ) * inside );
          c = mix( c, vec3( 1.0 ), max( hintLine.g, hintWide.g ) * ( 1.0 - hint.g ) );
          c = mix( c, markColor, 0.35 * hint.b );
          c = mix( c, markColor, hint.g );
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
