import { Effect, EffectAttribute, BlendFunction, Pass } from 'postprocessing';
import * as THREE from 'three';
import type { LookId } from '../core/types';

/**
 * Artistic looks. Each look is one variant of a single post-processing
 * shader, chosen by the LOOK define, so the GPU only compiles and runs the
 * code of the look on screen. (One shader with every look behind a uniform
 * was far too big for phones: compiling it froze them for seconds.)
 *
 * Paintings are protected: their canvas material writes a marker value into
 * the alpha channel of the scene render (ART_ALPHA). ArtMaskPass copies that
 * marker into a mask right after the scene is drawn, before bloom and other
 * passes can overwrite alpha. The look shader then puts the untouched colour
 * back wherever the mask is set. Frames and walls take the look; the image
 * itself is only lit and tone mapped, as in the realistic view.
 */

export const LOOK_META: Record<LookId, { label: string; hint: string; swatch: string }> = {
  realistic: { label: 'Realistic', hint: 'Natural light and materials', swatch: 'linear-gradient(135deg, #cfd8e3, #8d9aa8 55%, #4a4f58)' },
  cinematic: { label: 'Cinematic', hint: 'Sun shafts, film grain and a colour grade that follows the time of day', swatch: 'linear-gradient(135deg, #f3c27a, #b8654a 50%, #1f3d4f)' },
  painterly: { label: 'Painterly', hint: 'The building and landscape as an oil sketch', swatch: 'linear-gradient(135deg, #e9d48c, #7fa06b 45%, #3f5f8a)' },
  model: { label: 'Model', hint: "Clay surfaces and fine ink edges, like an architect's maquette", swatch: 'linear-gradient(135deg, #f4f1ea, #d8d2c8 60%, #8a8781)' },
  ink: { label: 'Ink and wash', hint: 'Pen lines and watercolour on paper', swatch: 'linear-gradient(135deg, #f6f1e4, #c8d3d6 50%, #3a3430)' },
  woodblock: { label: 'Woodblock', hint: 'An ukiyo-e print: flat pigments, bold key lines and a graded sky', swatch: 'linear-gradient(180deg, #33557d, #9fb5c4 45%, #efe3c8 60%, #b9442f)' },
};

export const LOOK_INDEX: Record<LookId, number> = { realistic: 0, cinematic: 1, painterly: 2, model: 3, ink: 4, woodblock: 5 };

/** Alpha value painting canvases write into the scene render. */
export const ART_ALPHA = 0.25;

/** Shared by the gallery's own materials; see triplanar() in materials.ts. */
export const lookMaterialUniforms = {
  /** 0 keeps material textures, 1 flattens them to plain surfaces (model look). */
  uFlatten: { value: 0 },
};

/** Patch a painting's canvas material so the look pass can leave it untouched. */
export function markArtMaterial<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>\n  gl_FragColor.a = ${ART_ALPHA.toFixed(2)};`,
    );
  };
  mat.customProgramCacheKey = () => 'art-canvas';
  return mat;
}

/** Copies the painting marker out of the scene render into a mask texture. */
export class ArtMaskPass extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  private mat: THREE.ShaderMaterial;
  constructor() {
    super('ArtMaskPass');
    this.needsSwap = false;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { inputBuffer: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `uniform sampler2D inputBuffer; varying vec2 vUv;
        void main() { float a = texture2D(inputBuffer, vUv).a; gl_FragColor = vec4(step(abs(a - ${ART_ALPHA.toFixed(2)}), 0.06), 0.0, 0.0, 1.0); }`,
      depthTest: false,
      depthWrite: false,
    });
    this.fullscreenMaterial = this.mat;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.target.texture.name = 'ArtMask';
  }
  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget) {
    this.mat.uniforms.inputBuffer.value = inputBuffer.texture;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
  }
  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
  }
  override dispose() {
    super.dispose();
    this.target.dispose();
  }
}

const fragment = /* glsl */ `
uniform sampler2D uArt;
uniform float uLite;
uniform vec3 uSun;        // screen uv of the sun, strength
uniform vec3 uSunColor;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uSat;
uniform float uContrast;
uniform float uFocus;     // metres
uniform float uDof;       // 0..1
uniform float uDay;
uniform float uScale;     // kernel scale: about 1 at 900 px tall
uniform float uVignette;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 saturate3(vec3 c, float s) { float l = luma(c); return max(mix(vec3(l), c, s), 0.0); }
vec3 contrast3(vec3 c, float k) { vec3 p = sqrt(max(c, 0.0)); p = (p - 0.5) * k + 0.5; return max(p, 0.0) * max(p, 0.0); }
float hash(vec2 p) { p = mod(p, 289.0); p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }

vec3 src(vec2 uv) { return texture2D(inputBuffer, uv).rgb; }
float rawDepth(vec2 uv) { return readDepth(uv); }
float isSky(float d) { return step(0.9999995, d); }
float invZ(vec2 uv) { return 1.0 / max(-getViewZ(readDepth(uv)), 1e-4); }

/* Creases and silhouettes: 1/z is linear across a plane in screen space, so its
   second difference is zero on flat surfaces and large at folds and outlines. */
float edgeAt(vec2 uv0, float w) {
  // Sample on texel centres, whole pixels apart: depth is read unfiltered, and
  // uneven rounding on sloping floors would otherwise read as false edges.
  vec2 uv = (floor(uv0 * resolution) + 0.5) * texelSize;
  vec2 o = texelSize * max(1.0, floor(w + 0.5));
  float c = invZ(uv);
  float l = invZ(uv - vec2(o.x, 0.0)), r = invZ(uv + vec2(o.x, 0.0));
  float d = invZ(uv - vec2(0.0, o.y)), u = invZ(uv + vec2(0.0, o.y));
  float lap = (abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c)) / c;
  float dist = 1.0 / c;
  return smoothstep(0.0012, 0.008, lap) * (1.0 - smoothstep(70.0, 260.0, dist));
}

/* Generalised Kuwahara: four square sectors, blended by how calm each one is. */
vec3 kuwahara(vec2 uv, float radius, int n) {
  vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  vec2 st = texelSize * radius / float(n - 1);
  for (int j = 0; j < 4; j++) {
    if (j >= n) break;
    for (int i = 0; i < 4; i++) {
      if (i >= n) break;
      vec2 o = vec2(float(i), float(j)) * st;
      vec3 a = src(uv + vec2(-o.x, -o.y)); m0 += a; s0 += a * a;
      vec3 b = src(uv + vec2( o.x, -o.y)); m1 += b; s1 += b * b;
      vec3 c = src(uv + vec2(-o.x,  o.y)); m2 += c; s2 += c * c;
      vec3 d = src(uv + vec2( o.x,  o.y)); m3 += d; s3 += d * d;
    }
  }
  float k = 1.0 / float(n * n);
  m0 *= k; m1 *= k; m2 *= k; m3 *= k;
  float v0 = dot(s0 * k - m0 * m0, vec3(1.0)), v1 = dot(s1 * k - m1 * m1, vec3(1.0));
  float v2 = dot(s2 * k - m2 * m2, vec3(1.0)), v3 = dot(s3 * k - m3 * m3, vec3(1.0));
  float w0 = 1.0 / (1e-5 + v0 * v0), w1 = 1.0 / (1e-5 + v1 * v1), w2 = 1.0 / (1e-5 + v2 * v2), w3 = 1.0 / (1e-5 + v3 * v3);
  return (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / (w0 + w1 + w2 + w3);
}

vec3 paper(vec2 px) {
  float fibres = fbm(px * vec2(0.9, 0.35) / 6.0);
  float grain = vnoise(px / 1.3);
  return vec3(0.955, 0.937, 0.893) * (0.965 + 0.025 * fibres + 0.02 * grain);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float art = texture2D(uArt, uv).r;
  vec3 base = inputColor.rgb;
  vec2 px = uv * resolution;
  float sky = isSky(depth);
  vec3 col = base;

#if LOOK == 0
  {
    // Realistic: the mild grade the app always had, now kept off the paintings.
    col = contrast3(saturate3(base, 1.12), 1.06);
  }
#elif LOOK == 1
  {
    // Cinematic: far depth of field (walk mode), sun shafts, time-of-day grade, grain.
    if (uDof > 0.0 && sky < 0.5) {
      float z = -getViewZ(depth);
      float coc = clamp((z - uFocus) / max(z, 0.001) * 1.6, 0.0, 1.0) * uDof;
      if (coc > 0.02) {
        vec3 acc = base; float wsum = 1.0;
        float r = coc * 5.0 * uScale;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 2.39996;
          float rr = sqrt((float(i) + 0.5) / 12.0) * r;
          vec2 o = vec2(cos(a), sin(a)) * rr * texelSize;
          acc += src(uv + o); wsum += 1.0;
        }
        base = acc / wsum;
      }
    }
    col = base;
    if (uSun.z > 0.001) {
      vec2 delta = (uSun.xy - uv);
      float dist = length(delta * vec2(aspect, 1.0));
      int steps = uLite > 0.5 ? 14 : 28;
      vec2 stepv = delta / float(steps) * 0.85;
      vec2 p = uv + stepv * hash(px + time);
      float acc = 0.0, decay = 1.0;
      for (int i = 0; i < 28; i++) {
        if (i >= steps) break;
        p += stepv;
        float s = isSky(readDepth(p)) * smoothstep(0.35, 1.2, luma(src(p)));
        acc += s * decay;
        decay *= 0.965;
      }
      acc /= float(steps);
      float fall = exp(-dist * 2.2);
      col += uSunColor * acc * uSun.z * fall * 0.85;
    }
    float l = luma(col);
    col *= mix(uShadowTint, uHighTint, smoothstep(0.02, 0.6, l));
    col = contrast3(saturate3(col, uSat), uContrast);
    col = col * 0.97 + vec3(0.012, 0.014, 0.02);
  }
#elif LOOK == 2
  {
    // Painterly: Kuwahara brushwork, a richer palette and canvas grain. The sky gets broader strokes.
    float ang = vnoise(px / (110.0 * uScale)) * 6.2832 + (sky > 0.5 ? 0.0 : 1.2);
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 q = vec2(dot(px, dir), dot(px, vec2(-dir.y, dir.x))) / uScale;
    float streak = vnoise(q * vec2(0.07, 0.75)) * 0.6 + vnoise(q * vec2(0.03, 0.3) + 7.0) * 0.4;
    vec2 uvb = uv + dir * (streak - 0.5) * texelSize * 7.0 * uScale;
    float radius = (sky > 0.5 ? 11.0 : 6.5) * uScale;
    col = uLite > 0.5 ? kuwahara(uvb, radius * 0.8, 3) : kuwahara(uvb, radius, 4);
    col *= 0.9 + 0.2 * streak;
    col = saturate3(col, 1.25);
    col = contrast3(col, 1.05);
    float lv = luma(col);
    col *= mix(vec3(0.96, 0.98, 1.05), vec3(1.04, 1.0, 0.94), smoothstep(0.1, 0.7, lv));
    float weave = 0.5 + 0.5 * sin(px.x * 1.7 / uScale) * sin(px.y * 1.7 / uScale);
    float canvasTex = 0.94 + 0.05 * weave + 0.05 * fbm(px / 3.0);
    col *= canvasTex;
    col *= 1.0 - 0.28 * edgeAt(uv, 1.5 * uScale);
  }
#elif LOOK == 3
  {
    // Architect's model: clay tones from the light alone, paper sky, fine ink edges.
    vec3 clay = vec3(0.95, 0.925, 0.885);
    float l = luma(base);
    vec3 c = clay * (0.1 + 1.05 * pow(clamp(l, 0.0, 1.2), 0.75));
    c = mix(c, base, 0.1);
    vec3 skyCol = mix(vec3(0.83, 0.83, 0.82), vec3(0.95, 0.945, 0.93), clamp(uv.y * 1.3 - 0.1, 0.0, 1.0)) * mix(0.32, 1.0, uDay);
    col = mix(c, skyCol, sky);
    float e = sky > 0.5 ? 0.0 : edgeAt(uv, uScale);
    col = mix(col, vec3(0.24, 0.23, 0.22) * mix(0.5, 1.0, uDay), e * 0.85);
  }
#elif LOOK == 4
  {
    // Ink and wash: wobbling pen lines, banded watercolour, pooled edges, paper.
    vec2 wob = (vec2(vnoise(px / 38.0), vnoise(px / 38.0 + 17.0)) - 0.5) * texelSize * 3.0 * uScale;
    vec2 uw = uv + wob;
    vec3 c = src(uw);
    float l = luma(c);
    float lp = sqrt(l);
    float bandsP = floor(lp * 5.0 + 0.5) / 5.0;
    float lp2 = mix(lp, bandsP, 0.45);
    float l2 = pow(lp2, 1.6);
    vec3 wash = saturate3(c, 0.8) * (l2 + 0.04) / (l + 0.04);
    vec3 pap = paper(px) * mix(0.34, 1.0, uDay);
    wash = mix(pap, wash * 1.06, 0.78);
    // Watercolour pools at the edges of each patch of colour.
    vec2 o = texelSize * 4.0 * uScale;
    vec3 mean = (src(uw + vec2(o.x, 0.0)) + src(uw - vec2(o.x, 0.0)) + src(uw + vec2(0.0, o.y)) + src(uw - vec2(0.0, o.y))) * 0.25;
    wash *= 1.0 - 0.3 * smoothstep(0.03, 0.22, length(c - mean));
    // Pigment granulation.
    wash *= 1.0 - 0.06 * (fbm(px / 2.2) - 0.5) - 0.06 * (fbm(px / 23.0) - 0.4);
    vec3 skyWash = mix(pap, saturate3(c, 0.7), 0.22 * uDay + 0.25 * (1.0 - uDay));
    col = mix(wash, skyWash, sky);
    float e = sky > 0.5 ? 0.0 : edgeAt(uw, 1.2 * uScale);
    float hatch = (1.0 - smoothstep(0.18, 0.4, lp)) * step(0.5, fract((px.x + px.y) / (5.0 * uScale))) * 0.22;
    col *= 1.0 - hatch * (1.0 - sky);
    col = mix(col, vec3(0.15, 0.13, 0.12), clamp(e * 0.9, 0.0, 0.9));
  }
#else
  {
    // Woodblock (ukiyo-e): calm areas of flat colour from a small set of
    // traditional pigments, bold key lines, the grain of the carved block,
    // and a sky graded from Prussian blue (bokashi).
    vec3 smoothCol = uLite > 0.5 ? src(uv) : kuwahara(uv, 3.5 * uScale, 3);
    vec3 cp = sqrt(max(smoothCol, 0.0));
    // Boost colour only where there is some: greys stay grey instead of turning into hues.
    float chroma = max(cp.r, max(cp.g, cp.b)) - min(cp.r, min(cp.g, cp.b));
    cp = clamp(mix(vec3(dot(cp, vec3(0.333))), cp, mix(0.85, 1.15, smoothstep(0.05, 0.16, chroma))), 0.0, 1.0);
    cp = clamp((cp - 0.5) * 1.1 + 0.53, 0.0, 1.0);
    vec3 pal[15];
    pal[0] = vec3(0.937, 0.890, 0.784);  // paper
    pal[1] = vec3(0.910, 0.765, 0.604);  // peach
    pal[2] = vec3(0.788, 0.592, 0.247);  // ochre
    pal[3] = vec3(0.725, 0.267, 0.184);  // vermilion
    pal[4] = vec3(0.788, 0.498, 0.478);  // rose
    pal[5] = vec3(0.541, 0.604, 0.416);  // sage
    pal[6] = vec3(0.247, 0.353, 0.259);  // pine
    pal[7] = vec3(0.200, 0.333, 0.490);  // Prussian blue
    pal[8] = vec3(0.624, 0.710, 0.769);  // pale blue
    pal[9] = vec3(0.137, 0.176, 0.271);  // indigo
    pal[10] = vec3(0.165, 0.145, 0.133); // sumi
    pal[11] = vec3(0.600, 0.570, 0.520); // stone
    pal[12] = vec3(0.780, 0.790, 0.790); // pale grey
    pal[13] = vec3(0.440, 0.430, 0.420); // slate
    pal[14] = vec3(0.300, 0.295, 0.300); // charcoal
    // Tone and hue are printed separately, as with woodblocks: lightness comes
    // in a few flat steps (several blocks of the same ink), and the hue is the
    // nearest pigment, used only where the scene has real colour. Greys and
    // lamp-lit walls therefore stay paper-toned instead of turning into pigments.
    float lum = dot(cp, vec3(0.299, 0.587, 0.114));
    float t = clamp(lum, 0.0, 1.0) * 4.0;
    float stepped = (floor(t) + smoothstep(0.4, 0.6, fract(t))) / 4.0;
    float tone = mix(0.15, 0.96, stepped);
    vec3 hn = cp / max(lum, 0.06);
    vec3 best = pal[0], second = pal[0];
    float bd = 1e9, sd = 1e9;
    for (int i = 1; i < 10; i++) {
      vec3 pn = pal[i] / dot(pal[i], vec3(0.299, 0.587, 0.114));
      vec3 dv = hn - pn;
      float dd = dot(dv, dv);
      if (dd < bd) { sd = bd; second = pn; bd = dd; best = pn; }
      else if (dd < sd) { sd = dd; second = pn; }
    }
    // Blend the two nearest hues across a narrow band, so small changes in
    // light slide an edge instead of flipping a patch to another pigment.
    float margin = (sd - bd) / max(bd + sd, 1e-4);
    vec3 hue = mix(second, best, 0.5 + 0.5 * smoothstep(0.0, 0.1, margin));
    vec3 paperN = pal[0] / dot(pal[0], vec3(0.299, 0.587, 0.114));
    vec3 wc = clamp(mix(paperN, hue, smoothstep(0.07, 0.18, chroma)) * tone, 0.0, 1.0);
    // Deep shadow leans to indigo, as in the prints.
    wc = mix(wc, pal[9], (1.0 - smoothstep(0.18, 0.45, tone)) * 0.35);
    // Bokashi sky: Prussian blue at the top fading to warm paper, tinted by the real sky at dusk.
    vec3 skyTop = mix(vec3(0.10, 0.13, 0.22), vec3(0.20, 0.36, 0.55), uDay);
    vec3 skyLow = mix(vec3(0.20, 0.22, 0.30), vec3(0.94, 0.88, 0.76), uDay);
    vec3 skyW = mix(skyLow, skyTop, smoothstep(0.42, 0.98, uv.y));
    skyW = mix(skyW, clamp(cp, 0.0, 1.0), 0.22);
    wc = mix(wc, skyW, sky);
    // Grain of the woodblock: long streaks where the ink was pressed.
    float grain = vnoise(vec2(px.x / (70.0 * uScale), px.y / (1.6 * uScale))) * 0.6 + vnoise(vec2(px.x / (19.0 * uScale), px.y / (0.9 * uScale)) + 3.0) * 0.4;
    wc *= 0.93 + 0.12 * grain;
    // Paper shows through the fibres.
    wc = mix(wc, pal[0], 0.05 * fbm(px / 2.0));
    // Key lines from the outlines and folds of the building and land.
    float e = sky > 0.5 ? 0.0 : edgeAt(uv, 1.6 * uScale);
    wc = mix(wc, vec3(0.13, 0.12, 0.13), clamp(e * 1.1, 0.0, 0.92));
    col = wc * wc;   // back to linear light for the rest of the chain
  }
#endif

  // Paintings keep their own colour; frames, walls and sky take the look.
  col = mix(col, base, art);
#if LOOK == 1
  col += (hash(px + fract(time * 13.7) * 91.0) - 0.5) * 0.035 * (1.0 - art);
#endif
  vec2 vc = (uv - 0.5) * vec2(1.0, 1.0 / max(aspect, 0.5));
  col *= mix(1.0, 1.0 - smoothstep(0.3, 0.85, length(vc) * 1.2), uVignette);
  outputColor = vec4(max(col, 0.0), 1.0);
}
`;

export class LookEffect extends Effect {
  constructor(mask: THREE.Texture, look: LookId = 'realistic') {
    super('LookEffect', fragment, {
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      blendFunction: BlendFunction.SRC,
      defines: new Map([['LOOK', String(LOOK_INDEX[look])]]),
      uniforms: new Map<string, THREE.Uniform>([
        ['uArt', new THREE.Uniform(mask)],
        ['uLite', new THREE.Uniform(0)],
        ['uSun', new THREE.Uniform(new THREE.Vector3())],
        ['uSunColor', new THREE.Uniform(new THREE.Color(1, 0.9, 0.7))],
        ['uShadowTint', new THREE.Uniform(new THREE.Vector3(1, 1, 1))],
        ['uHighTint', new THREE.Uniform(new THREE.Vector3(1, 1, 1))],
        ['uSat', new THREE.Uniform(1)],
        ['uContrast', new THREE.Uniform(1)],
        ['uFocus', new THREE.Uniform(10)],
        ['uDof', new THREE.Uniform(0)],
        ['uDay', new THREE.Uniform(1)],
        ['uScale', new THREE.Uniform(1)],
        ['uVignette', new THREE.Uniform(0.3)],
      ]),
    });
  }
  /** Switch to another look's variant. Returns true if the pass must rebuild its shader. */
  setLook(look: LookId) {
    const v = String(LOOK_INDEX[look]);
    if (this.defines.get('LOOK') === v) return false;
    this.defines.set('LOOK', v);
    return true;
  }
  u<T>(name: string) {
    return this.uniforms.get(name) as THREE.Uniform<T>;
  }
}

/**
 * Photo-mode depth of field: a disc blur whose size grows with distance from
 * the focal plane. It runs after the look, on the finished image, so it works
 * the same in every look. Nearer, sharper samples get less weight, so a crisp
 * foreground does not smear over the background behind it.
 */
const dofFragment = /* glsl */ `
uniform float uFocus;
uniform float uAperture;
uniform float uMaxR;

// uAperture already includes the focal length: long lenses blur more, wide ones less.
float cocAt(float z) { return clamp(abs(z - uFocus) / max(z, 0.001) * uAperture * 1.6, 0.0, 1.0); }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z = -getViewZ(depth);
  float coc = cocAt(z);
  if (coc < 0.02) { outputColor = inputColor; return; }
  vec3 acc = inputColor.rgb;
  float wsum = 1.0;
  float r = coc * uMaxR;
  for (int i = 0; i < 28; i++) {
    float a = float(i) * 2.39996;
    float rr = sqrt((float(i) + 0.5) / 28.0) * r;
    vec2 o = vec2(cos(a), sin(a)) * rr * texelSize;
    float zs = -getViewZ(readDepth(uv + o));
    float w = zs < z ? cocAt(zs) : 1.0;
    acc += texture2D(inputBuffer, uv + o).rgb * w;
    wsum += w;
  }
  outputColor = vec4(acc / wsum, 1.0);
}
`;

export class PhotoDofEffect extends Effect {
  constructor() {
    super('PhotoDofEffect', dofFragment, {
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, THREE.Uniform>([
        ['uFocus', new THREE.Uniform(10)],
        ['uAperture', new THREE.Uniform(0.5)],
        ['uMaxR', new THREE.Uniform(12)],
      ]),
    });
  }
  u<T>(name: string) {
    return this.uniforms.get(name) as THREE.Uniform<T>;
  }
}
