/**
 * Photographs a build. One picture is the average of many quick ones, each with the lights and the
 * pixel grid moved a little: that gives soft shadows, darker corners and smooth lines, all real.
 * The app can show the average as it grows: call `sample` once per frame, and `restart` on a change.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { backdrop, shadowFloor, throughPlastic } from './materials.ts';
import { LAYERS, type BuildScene } from './scene.ts';
import { frame, type View } from './views.ts';

const FOV = 26;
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
/** How far transparent plastic shifts what is behind it, in LDU. */
const BEND = 5;
/** Edges of transparent parts that lie behind another transparent surface are this faint. */
const INNER_EDGES = 0.3;
const RED_GREEN_BLUE = ['#ff0000', '#00ff00', '#0000ff'] as const;

export class Studio {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);
  readonly #key = lamp(2048);
  readonly #dome = Array.from({ length: DOME_LIGHTS }, () => lamp(1024));
  readonly #floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowFloor());
  readonly #backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdrop());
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
  readonly #develop = new FullScreenQuad(developMaterial(this.#sum.texture));
  #build: BuildScene | undefined;
  #view: View = { azimuth: 0, elevation: 0 };
  #count = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = THREE.BasicShadowMap;
    this.#renderer.autoClear = false;
    // Once for each quick picture, not for each of its passes.
    this.#renderer.shadowMap.autoUpdate = false;
    this.#scene.environment = surroundings(this.#renderer);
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
    this.restart();
  }

  look(view: View): void {
    this.#view = view;
    this.restart();
  }

  resize(width: number, height: number): void {
    this.#renderer.setSize(width, height, false);
    for (const target of [this.#solid, this.#optics, this.#whole, this.#sum]) target.setSize(width, height);
    this.restart();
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

  /** Adds one more sample to the average, of the `total` that are planned. */
  sample(total: number): void {
    const build = this.#build;
    if (!build) throw new Error('Nothing to photograph: call show first');
    if (this.#count === 0) this.#start(build, total);
    const i = this.#count++;
    const { width, height } = this.#solid;
    this.#camera.setViewOffset(width, height, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, width, height);
    this.#aim(this.#key, keyDirection(this.#view, i), KEY * Math.PI, build);
    this.#dome.forEach((light, k) => {
      const { direction, light: strength } = domeSample(i * DOME_LIGHTS + k);
      this.#aim(light, direction, strength, build);
    });

    this.#renderer.setRenderTarget(this.#sum);
    if (i === 0) this.#renderer.clear();
    if (build.transparentShadows.length === 0) {
      this.#quickPicture(build, '#ffffff');
      return;
    }
    RED_GREEN_BLUE.forEach((color, channel) => {
      build.transparentShadows.forEach(({ mesh, passes }, k) => {
        mesh.castShadow = (halton(i + 1, 11) + k * 0.6180339887498949) % 1 > passes[channel]!;
      });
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

  #pass(target: THREE.WebGLRenderTarget, layer: number, clear?: 'all' | 'color'): void {
    this.#renderer.setRenderTarget(target);
    if (clear) {
      this.#renderer.setClearColor(0, 0);
      this.#renderer.clear(true, clear === 'all', false);
    }
    this.#camera.layers.set(layer);
    this.#renderer.render(this.#scene, this.#camera);
  }

  /** Puts the average so far on the canvas. */
  present(): void {
    (this.#develop.material as THREE.ShaderMaterial).uniforms['count']!.value = this.#count;
    this.#renderer.setRenderTarget(null);
    this.#develop.render(this.#renderer);
  }

  #start(build: BuildScene, total: number): void {
    const { width, height } = this.#solid;
    const aspect = width / height;
    const pose = frame(build.corners, this.#view, FOV, aspect);
    const distance = new THREE.Vector3(...pose.position).distanceTo(build.center);
    this.#camera.aspect = aspect;
    this.#camera.near = Math.max(1, distance - build.radius * 1.5);
    this.#camera.far = distance + build.radius * 60;
    this.#camera.position.set(...pose.position);
    this.#camera.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(...pose.right), new THREE.Vector3(...pose.up), new THREE.Vector3(...pose.back)),
    );
    this.#camera.updateProjectionMatrix();

    for (const lines of [build.lines.solid, build.lines.transparent]) {
      lines.uniforms['size']!.value.set(width, height);
      lines.uniforms['width']!.value = Math.max(0.8, Math.min(width, height) / 900);
    }
    // Half the picture's height is 1 in the picture's own measure, and this many LDU at the build.
    const reach = BEND / (2 * distance * Math.tan((FOV * Math.PI) / 360));
    (this.#through.material as THREE.ShaderMaterial).uniforms['reach']!.value.set(reach / aspect, reach);
    (this.#backdrop.material as THREE.ShaderMaterial).uniforms['aspect']!.value = aspect;

    // What the floor receives where nothing is in the way, so that it is invisible there.
    let full = 0;
    for (let i = 0; i < total; i++) full += Math.max(0, keyDirection(this.#view, i).y) * KEY;
    for (let i = 0; i < total * DOME_LIGHTS; i++) {
      const { direction, light } = domeSample(i);
      full += (Math.max(0, direction.y) * light) / Math.PI;
    }
    (this.#floor.material as ReturnType<typeof shadowFloor>).userData.fullLight.value = full / total;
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

/** Divides the sum, softens only what is brighter than paper, and writes screen colors. */
function developMaterial(sum: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { sum: { value: sum }, count: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D sum;
      uniform float count;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D( sum, vUv ).rgb / count;
        float peak = max( c.r, max( c.g, c.b ) );
        const float knee = 0.88;
        if ( peak > knee ) {
          float soft = knee + ( 1.0 - knee ) * ( 1.0 - exp( -( peak - knee ) / ( 1.0 - knee ) ) );
          c = mix( c * soft / peak, vec3( soft ), 0.15 * ( 1.0 - soft / peak ) );
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
