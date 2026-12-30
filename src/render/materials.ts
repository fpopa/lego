/** Plastic, metal, tinted plastic and edge lines. */
import * as THREE from 'three';
import type { Color } from '../ldraw/colors.ts';

/**
 * Light that reaches everything alike, also what lies in the shadow of all lamps. The studio uses it
 * when it has time for only a few lamps; all materials share it.
 */
export const fillLight = { value: 0 };

/**
 * The studio lights a build by many directional lights in turn and averages the pictures. That gives
 * real soft shadows for diffuse light, but a mirror image of a directional light is a dot. So gloss
 * comes only from the surroundings picture (the environment map), and diffuse light only from the
 * lights. Gloss is dimmed where little light arrives, or the inside of a brick would shine.
 */
function splitLighting(material: THREE.MeshPhysicalMaterial, { diffuse = 1, gloss = 1 } = {}): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms['fillLight'] = fillLight;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float fillLight;\nvoid main() {')
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `
        #include <lights_physical_fragment>
        // Never quite black, so that the arriving light can be worked out from the reflected light.
        vec3 workColor = max( material.diffuseColor, vec3( 0.004 ) );
        material.diffuseContribution = workColor * ( 1.0 - metalness );
        `,
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        vec3 arriving = reflectedLight.directDiffuse / workColor + fillLight;
        reflectedLight.directDiffuse = arriving * material.diffuseColor * ${diffuse.toFixed(3)};
        reflectedLight.indirectDiffuse *= 0.0;
        reflectedLight.directSpecular *= 0.0;
        // Pure colors get less gloss, which would wash them out.
        vec3 share = min( material.diffuseColor / 0.004, 1.0 );
        vec3 dimming = metalness > 0.5 ? vec3( 1.0 ) : arriving * ( share.r + share.g + share.b ) / 3.0;
        reflectedLight.indirectSpecular *= dimming * ${gloss.toFixed(3)};
        `,
      );
  };
  material.customProgramCacheKey = () => `split-${diffuse}-${gloss}`;
}

const GLOSS: Record<Color['finish'], { roughness: number; metalness: number }> = {
  solid: { roughness: 0.28, metalness: 0 },
  rubber: { roughness: 0.75, metalness: 0 },
  chrome: { roughness: 0.08, metalness: 1 },
  metal: { roughness: 0.32, metalness: 0.85 },
  'matte-metallic': { roughness: 0.42, metalness: 0.6 },
  pearlescent: { roughness: 0.36, metalness: 0.35 },
  glitter: { roughness: 0.3, metalness: 0 },
  speckle: { roughness: 0.35, metalness: 0.2 },
};

export function plastic(color: Color): THREE.Material {
  const material = new THREE.MeshPhysicalMaterial({
    color: color.value,
    ...GLOSS[color.finish],
    specularIntensity: 0.6,
    side: THREE.DoubleSide,
    // Pushes faces back a little so that the lines drawn on them win.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  if (color.luminance > 0) {
    material.emissive.set(color.value);
    material.emissiveIntensity = color.luminance * 0.5;
  }
  // The surroundings are kept dim so that plastic keeps its color. Metal is all reflection and needs more.
  splitLighting(material, { gloss: 1 + 2 * material.metalness });
  return material;
}

/**
 * Transparent plastic. The studio draws it over a finished picture of the solid parts, in two steps:
 * - `optics` writes what each surface does to light passing through, as plain sums, so that the order
 *   of the surfaces does not matter: how much it absorbs, and which way it bends the light.
 * - `gloss` adds what the surface reflects.
 */
export function transparent(color: Color): { optics: THREE.Material; gloss: THREE.Material } {
  const optics = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { absorbed: { value: absorption(color) } },
    vertexShader: /* glsl */ `
      out vec3 vNormal;
      out vec3 vView;
      void main() {
        vec4 at = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
        vNormal = normalMatrix * mat3( instanceMatrix ) * normal;
        vView = -at.xyz;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      layout( location = 0 ) out vec4 absorbedLight;
      layout( location = 1 ) out vec4 bend;
      uniform vec3 absorbed;
      in vec3 vNormal;
      in vec3 vView;
      void main() {
        vec3 n = normalize( vNormal );
        float facing = abs( dot( n, normalize( vView ) ) );
        // LDraw parts are not closed solids, so the way through the plastic cannot be measured. Each
        // surface stands for half a wall, which is thicker when seen at a slant.
        float thickness = 1.0 / max( facing, 0.3 );
        float reflected = 0.04 + 0.96 * pow( 1.0 - facing, 5.0 );
        absorbedLight = vec4( absorbed * thickness - log( 1.0 - min( reflected, 0.75 ) ), 1.0 );
        // A thin prism turns light toward its thick side. The two faces of a flat wall cancel out, and
        // rims, corners and round walls do not: that is what makes them visible.
        bend = vec4( n.xy / max( facing, 0.5 ), 0.0, 1.0 );
      }`,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  const gloss = new THREE.MeshPhysicalMaterial({
    color: color.value,
    roughness: 0.1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  splitLighting(gloss, { diffuse: 0.03, gloss: 0.7 });
  return { optics, gloss };
}

/**
 * What one surface takes out of the light, as an exponent for each of red, green and blue. LDraw's
 * value is how the part looks, dark because light passes several walls. Taken as the color of one
 * wall it would turn dark parts black, so most of the darkness is divided out and the hue kept.
 */
function absorption(color: Color): THREE.Vector3 {
  const c = new THREE.Color(color.value).toArray();
  const brightest = Math.max(...c, 0.02);
  return new THREE.Vector3(...c.map((v) => 0.015 - 0.24 * Math.log(Math.max(0.03, v / brightest ** 0.8))));
}

/** The share of light that gets through a whole part, for its shadow. */
export function letsThrough(color: Color): THREE.Vector3Tuple {
  return absorption(color).multiplyScalar(-3).toArray().map((v) => 0.92 * Math.exp(v)) as THREE.Vector3Tuple;
}

/** Puts the transparent parts over the picture of the solid ones. */
export function throughPlastic(solid: THREE.Texture, absorbed: THREE.Texture, bend: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { solid: { value: solid }, absorbed: { value: absorbed }, bend: { value: bend }, reach: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D solid;
      uniform sampler2D absorbed;
      uniform sampler2D bend;
      uniform vec2 reach;
      varying vec2 vUv;
      void main() {
        vec2 turned = texture2D( bend, vUv ).xy;
        float amount = length( turned );
        turned /= max( 1.0, amount );
        vec3 behind = texture2D( solid, vUv - turned * reach ).rgb;
        // Strongly bent light comes from beside the backdrop, where a studio is dark.
        float dark = 0.4 * smoothstep( 0.25, 1.6, amount );
        // Deep inside a stack, light also arrives from the sides. So what all three colors lose alike
        // has a limit, and the difference between them, the hue, has none.
        vec3 lost = texture2D( absorbed, vUv ).rgb;
        float alike = min( lost.r, min( lost.g, lost.b ) );
        lost += 0.9 * ( 1.0 - exp( -alike / 0.9 ) ) - alike;
        gl_FragColor = vec4( behind * exp( -lost ) * ( 1.0 - dark ), 1.0 );
      }`,
    depthTest: false,
    depthWrite: false,
  });
}

/** Draws nothing, but can cast a shadow. */
export function shadowOnly(): THREE.Material {
  return new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
}

/** What `marking` materials read about each new piece: see `MarkTable` in scene.ts. */
export interface MarkUniforms {
  marks: { value: THREE.Texture | null };
  /** Where the pieces of the mesh being drawn start in the table. Below 0: they are not in it. */
  first: { value: number };
}

/** Draws new pieces for the program to read, not for the eye. `color` is GLSL: `mark` holds the piece's row. */
export function marking(color: string, { through = false } = {}): THREE.ShaderMaterial {
  const uniforms: MarkUniforms = { marks: { value: null }, first: { value: -1 } };
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...uniforms },
    vertexShader: /* glsl */ `
      uniform sampler2D marks;
      uniform float first;
      flat out vec4 mark;
      void main() {
        mark = first < 0.0 ? vec4( -1.0 ) : texelFetch( marks, ivec2( int( first ) + gl_InstanceID, 0 ), 0 );
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: `flat in vec4 mark;\nout vec4 color;\nvoid main() { ${color} }`,
    side: THREE.DoubleSide,
    depthTest: !through,
    depthWrite: !through,
  });
}

/** Of an arrow: how wide its head is, how long that is, and how wide the shaft is, for one of length 1. */
const ARROW = { head: 0.62, neck: 0.5, shaft: 0.25 };

/** A flat arrow that keeps its broad side to the camera. Drawn for the program to read: in green, or in blue to be faint. */
export function arrow(tip: THREE.Vector3, way: THREE.Vector3, length: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const { head, neck, shaft } = ARROW;
  const corners = [0, 0, neck, head / 2, neck, -head / 2, neck, shaft / 2, 1, shaft / 2, 1, -shaft / 2, neck, -shaft / 2];
  // x: how far behind the tip, y: to the side.
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: 21 }, (_, i) => (i % 3 === 2 ? 0 : corners[Math.floor(i / 3) * 2 + (i % 3)]!)), 3))
    .setIndex([0, 1, 2, 3, 4, 5, 3, 5, 6]);
  const material = new THREE.ShaderMaterial({
    uniforms: { tip: { value: tip }, way: { value: way }, size: { value: length }, faint: { value: false } },
    vertexShader: /* glsl */ `
      uniform vec3 tip;
      uniform vec3 way;
      uniform float size;
      void main() {
        vec3 at = ( modelViewMatrix * vec4( tip, 1.0 ) ).xyz;
        vec3 along = normalize( mat3( modelViewMatrix ) * way );
        vec3 side = normalize( cross( along, at ) + vec3( 1e-6 ) );
        gl_Position = projectionMatrix * vec4( at + size * ( side * position.y - along * position.x ), 1.0 );
      }`,
    fragmentShader: 'uniform bool faint; void main() { gl_FragColor = faint ? vec4( 0.0, 0.0, 1.0, 0.0 ) : vec4( 0.0, 1.0, 0.0, 0.0 ); }',
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Marks where the nearest transparent surface is, without drawing it. */
export function depthOnly(): THREE.Material {
  return new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
}

/**
 * LDraw's edge lines, a fixed number of pixels wide. An edge of a curved face is drawn only where it
 * is the outline: where both of its control points lie on the same side of it on screen.
 */
export function edgeLines(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { size: { value: new THREE.Vector2(1, 1) }, width: { value: 1 }, strength: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform vec2 size;
      uniform float width;
      attribute vec3 end;
      attribute vec3 controlA;
      attribute vec3 controlB;
      attribute vec2 corner;
      attribute vec4 lineColor;
      varying vec4 vColor;
      vec2 onScreen( vec4 clip ) { return clip.xy / clip.w * size * 0.5; }
      float side( vec2 d, vec2 p ) { return d.x * p.y - d.y * p.x; }
      void main() {
        mat4 m = projectionMatrix * modelViewMatrix * instanceMatrix;
        vec4 a = m * vec4( position, 1.0 );
        vec4 b = m * vec4( end, 1.0 );
        vec2 d = onScreen( b ) - onScreen( a );
        vColor = lineColor;
        bool always = controlA == controlB;
        if ( ! always ) {
          vec2 pa = onScreen( m * vec4( controlA, 1.0 ) ) - onScreen( a );
          vec2 pb = onScreen( m * vec4( controlB, 1.0 ) ) - onScreen( a );
          if ( side( d, pa ) * side( d, pb ) < 0.0 ) {
            gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
            return;
          }
        }
        vec2 along = length( d ) > 0.0001 ? normalize( d ) : vec2( 1.0, 0.0 );
        vec4 at = corner.x < 0.5 ? a : b;
        vec2 shift = vec2( -along.y, along.x ) * corner.y + along * ( corner.x - 0.5 );
        at.xy += shift * width / size * at.w;
        // A touch nearer than the faces it lies between, or it comes out dotted.
        at.z -= 0.0003 * at.w;
        gl_Position = at;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      uniform float strength;
      void main() { gl_FragColor = vec4( vColor.rgb, vColor.a * strength ); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Darkens the backdrop where the build keeps light from the floor, and shows nothing else. `fadeOver`
 * is the size of the picture in pixels, for shadows that end before its edges do; 0 is for all of them.
 */
export function shadowFloor(): THREE.MeshLambertMaterial & { userData: { fullLight: { value: number }; strength: { value: number }; fadeOver: { value: THREE.Vector2 } } } {
  const material = new THREE.MeshLambertMaterial({
    color: 'white',
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
  });
  const uniforms = { fullLight: { value: 1 }, strength: { value: 0.75 }, fadeOver: { value: new THREE.Vector2() } };
  material.userData = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { fillLight });
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float fullLight;\nuniform float strength;\nuniform float fillLight;\nuniform vec2 fadeOver;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
          vec3 light = 1.0 - strength + strength * ( reflectedLight.directDiffuse + fillLight ) / ( fullLight + fillLight );
          if ( fadeOver.x > 0.0 ) {
            // How far in from the nearest edges of the picture.
            vec2 at = gl_FragCoord.xy / fadeOver;
            vec2 inside = smoothstep( 0.0, 0.14, min( at, 1.0 - at ) );
            light = mix( vec3( 1.0 ), light, inside.x * inside.y );
          }
          gl_FragColor = vec4( light, 1.0 );`,
      );
  };
  return material as ReturnType<typeof shadowFloor>;
}

/** A soft photo-studio backdrop, lighter in the middle. Colors are linear light. */
export function backdrop({ middle, rim }: { middle: string; rim: string }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      middle: { value: new THREE.Color(middle) },
      rim: { value: new THREE.Color(rim) },
      aspect: { value: 1 },
    },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
    fragmentShader: /* glsl */ `
      uniform vec3 middle;
      uniform vec3 rim;
      uniform float aspect;
      varying vec2 vAt;
      void main() {
        float d = length( vAt * vec2( min( aspect, 1.6 ), 1.0 ) * 0.62 );
        gl_FragColor = vec4( mix( middle, rim, smoothstep( 0.15, 1.25, d ) ), 1.0 );
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
