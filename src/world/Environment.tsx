import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Sky as SkyImpl } from 'three/examples/jsm/objects/Sky.js';
import type { EnvId } from '../core/types';
import { setReflectiveEnv } from '../render/materials';
import { useGallery } from '../state/gallery';
import { useUI } from '../state/ui';
import { buildBigCity, buildSmallCity } from './env/city';
import { buildAlpine, buildCoast, buildDesert, buildMeadow, type EnvBuild } from './env/nature';
import { dayFactor, horizonColor, moonDirection, skyState, sunColor, sunDirection } from './env/sun';

export const ENVIRONMENTS: Record<EnvId, { label: string; build: () => EnvBuild; haze: string; turbidity: number; rayleigh: number; mie: number; glow: number }> = {
  meadow: { label: 'Meadow', build: buildMeadow, haze: '#b9cde0', turbidity: 3, rayleigh: 1.4, mie: 0.004, glow: 0 },
  coast: { label: 'Coast', build: buildCoast, haze: '#b4cfe2', turbidity: 2.5, rayleigh: 1.6, mie: 0.003, glow: 0.05 },
  desert: { label: 'Desert', build: buildDesert, haze: '#e0cdb0', turbidity: 7, rayleigh: 1.0, mie: 0.006, glow: 0 },
  alpine: { label: 'Alpine', build: buildAlpine, haze: '#c6d4e3', turbidity: 2, rayleigh: 1.9, mie: 0.003, glow: 0 },
  smallCity: { label: 'Small city', build: buildSmallCity, haze: '#c3cbd3', turbidity: 4.5, rayleigh: 1.2, mie: 0.005, glow: 0.45 },
  bigCity: { label: 'Big city', build: buildBigCity, haze: '#bcc2c8', turbidity: 7, rayleigh: 1.0, mie: 0.007, glow: 1 },
};

function makeSky(env: EnvId) {
  const sky = new SkyImpl();
  sky.scale.setScalar(4500);
  const e = ENVIRONMENTS[env];
  const u = sky.material.uniforms;
  u.turbidity.value = e.turbidity;
  u.rayleigh.value = e.rayleigh;
  u.mieCoefficient.value = e.mie;
  u.mieDirectionalG.value = 0.72;
  return sky;
}

/** Dark blue dome added over the sky at night, so it never goes pitch black. */
function nightDome() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: { uNight: { value: 0 }, uGlow: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader:
      'varying vec3 vDir; uniform float uNight; uniform float uGlow; void main(){ float h = clamp(vDir.y,0.0,1.0); vec3 c = mix(vec3(0.05,0.075,0.13), vec3(0.008,0.012,0.03), pow(h,0.5)); c += vec3(0.16,0.09,0.045) * uGlow * pow(1.0 - h, 6.0); gl_FragColor = vec4(c*uNight,1.0); }',
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), m);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

function stars() {
  const n = 2500;
  const pos = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  let s = 9;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2;
    const y = Math.abs(u);
    const rr = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * rr * 3800, y * 3800, Math.sin(a) * rr * 3800], i * 3);
    sizes[i] = 0.5 + Math.pow(rand(), 6) * 2.5;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uNight: { value: 0 } },
    vertexShader: 'attribute float size; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*1.6; gl_Position = projectionMatrix*mv; gl_Position.z = gl_Position.w*0.9999; }',
    fragmentShader: 'uniform float uNight; void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(d)); gl_FragColor = vec4(vec3(1.0,0.97,0.92)*a*uNight*1.6,1.0); }',
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = -1;
  return p;
}

/** Sky, sun, moon, fog, image-based lighting and the surrounding landscape. */
export function Environment() {
  const env = useGallery((s) => s.doc.environment);
  const time = useGallery((s) => s.doc.time);
  const quality = useUI((s) => s.quality);
  const { scene, gl, camera } = useThree();

  const sky = useMemo(() => makeSky(env), [env]);
  const dome = useMemo(nightDome, []);
  const starField = useMemo(stars, []);
  const sunLight = useMemo(() => {
    const l = new THREE.DirectionalLight('#fff', 3);
    l.castShadow = true;
    l.shadow.camera.near = 1;
    l.shadow.camera.far = 600;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.03;
    return l;
  }, []);
  const moonLight = useMemo(() => new THREE.DirectionalLight('#9fb4ff', 0), []);
  const hemi = useMemo(() => new THREE.HemisphereLight('#bcd3ff', '#3b3426', 0.2), []);

  // Landscape for the chosen environment.
  const built = useMemo(() => ENVIRONMENTS[env].build(), [env]);
  useEffect(() => () => built.dispose(), [built]);

  // Shadow quality.
  useEffect(() => {
    const size = quality === 'low' ? 1024 : 2048;
    const range = quality === 'high' ? 70 : 55;
    sunLight.shadow.mapSize.set(size, size);
    const c = sunLight.shadow.camera as THREE.OrthographicCamera;
    c.left = -range; c.right = range; c.top = range; c.bottom = -range;
    c.updateProjectionMatrix();
    sunLight.shadow.map?.dispose();
    sunLight.shadow.map = null as unknown as THREE.WebGLRenderTarget;
  }, [quality, sunLight]);

  // Image-based lighting from the sky, regenerated when the time changes.
  const pmrem = useMemo(() => new THREE.PMREMGenerator(gl), [gl]);
  const envScene = useMemo(() => {
    const s = new THREE.Scene();
    const sk = makeSky(env);
    s.add(sk);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 16), new THREE.MeshBasicMaterial({ color: '#5a5448' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -20;
    s.add(ground);
    return { scene: s, sky: sk, ground };
  }, [env]);
  const envTarget = useRef<THREE.WebGLRenderTarget | null>(null);
  useEffect(() => {
    const h = setTimeout(() => {
      const sun = sunDirection(time);
      const day = dayFactor(sun);
      envScene.sky.material.uniforms.sunPosition.value.copy(sun);
      (envScene.ground.material as THREE.MeshBasicMaterial).color.set('#6a6352').multiplyScalar(0.05 + day * 0.6);
      const next = pmrem.fromScene(envScene.scene, 0, 1, 5000);
      envTarget.current?.dispose();
      envTarget.current = next;
      scene.environment = next.texture;
      setReflectiveEnv(next.texture);
    }, 60);
    return () => clearTimeout(h);
  }, [time, envScene, pmrem, scene]);
  useEffect(() => () => {
    envTarget.current?.dispose();
    pmrem.dispose();
  }, [pmrem]);

  useEffect(() => {
    scene.fog = new THREE.Fog('#b9cde0', 180, 2200);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  const clock = useRef(0);
  const focus = new THREE.Vector3();
  useFrame((_, dt) => {
    clock.current += dt;
    const t = useGallery.getState().doc.time;
    const sun = sunDirection(t);
    const day = dayFactor(sun);
    const night = 1 - day;
    skyState.sun.copy(sun);
    skyState.day = day;
    skyState.night = night;
    sky.material.uniforms.sunPosition.value.copy(sun);
    (dome.material as THREE.ShaderMaterial).uniforms.uNight.value = night;
    (dome.material as THREE.ShaderMaterial).uniforms.uGlow.value = ENVIRONMENTS[env].glow;
    (starField.material as THREE.ShaderMaterial).uniforms.uNight.value = Math.max(0, night - 0.3) / 0.7;

    // Sun follows the camera so its shadow map covers what you look at.
    camera.getWorldDirection(focus);
    focus.multiplyScalar(18).add(camera.position);
    focus.y = Math.max(0, Math.min(focus.y, 60));
    const snapStep = 0.5;
    focus.set(Math.round(focus.x / snapStep) * snapStep, Math.round(focus.y / snapStep) * snapStep, Math.round(focus.z / snapStep) * snapStep);
    const above = Math.max(0, sun.y);
    sunLight.position.copy(focus).addScaledVector(sun, 250);
    sunLight.target.position.copy(focus);
    sunLight.target.updateMatrixWorld();
    sunLight.color.copy(sunColor(sun));
    sunLight.intensity = 3.2 * Math.min(1, above * 4) * day;
    // Never toggle `visible` on lights: a changed light count recompiles every shader.

    const moon = moonDirection(t);
    moonLight.position.copy(focus).addScaledVector(moon, 250);
    moonLight.target.position.copy(focus);
    moonLight.target.updateMatrixWorld();
    moonLight.intensity = 0.22 * night * Math.max(0, moon.y);

    // Keep sky reflections modest: they light interiors from every side and
    // tint white walls blue. A neutral hemisphere light does the fill instead.
    // City sky glow lifts the night a little and tints it warm.
    const glow = ENVIRONMENTS[env].glow * night;
    // A floor of fill light stands in for bounce light indoors after dark.
    hemi.intensity = 0.15 + 0.36 * day + glow * 0.4;
    hemi.color.set('#f1efe9').lerp(new THREE.Color('#5a6688'), night).lerp(new THREE.Color('#8a7b6a'), glow * 0.6);
    hemi.groundColor.set('#d9cfbb').multiplyScalar(0.3 + 0.7 * day).lerp(new THREE.Color('#7a5a3c'), glow * 0.8);
    scene.environmentIntensity = 0.02 + 0.06 * day;

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(horizonColor(sun, new THREE.Color(ENVIRONMENTS[env].haze))).lerp(new THREE.Color('#2e241d'), glow * 0.7);
      scene.fog.far = env === 'bigCity' ? 1700 : 2400;
    }
    gl.toneMappingExposure = 0.6 + night * 0.45;
    built.update?.(clock.current, night);
  });

  return (
    <>
      <primitive object={sky} />
      <primitive object={dome} />
      <primitive object={starField} />
      <primitive object={sunLight} />
      <primitive object={sunLight.target} />
      <primitive object={moonLight} />
      <primitive object={moonLight.target} />
      <primitive object={hemi} />
      <primitive object={built.group} />
    </>
  );
}
