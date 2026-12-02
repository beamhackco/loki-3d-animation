"use client";

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { MathUtils, NoColorSpace, PlaneGeometry, ShaderMaterial, TextureLoader, type IUniform, type Mesh, type PerspectiveCamera, type Texture } from "three";
import { pointerState } from "@/hooks/useSceneAnimation";
import { noiseUniform, sceneUniforms } from "@/lib/sceneUniforms";
import { scroll, TITLE_ARRIVE, TITLE_FROM } from "@/lib/scrollFilm";
import { SCROLL_FILM } from "@/lib/stage";
import { createTitleGeometry, TITLE_ART, TITLE_SIZE } from "@/lib/titleGeometry";
import { useSceneStore } from "@/store/sceneStore";
import { titleFragment, titleShadowFragment, titleShadowVertex, titleVertex } from "@/shaders/titleShader";

/** In front of the camera, short of the rival (3.6 away at the end) and inside the focus. */
const DEPTH = 2.8;
/** After the mist layers (10 + their depth), before the dust (18): the title hangs in front of the haze. */
const SHADOW_ORDER = 16;
const TITLE_ORDER = 17;
/** Without the scroll film the title sweeps in once, over this many seconds. */
const SWEEP = 1.8;

const ease = (t: number) => t * t * (3 - 2 * t);

/** The supplied artwork, projected onto the letters once it arrives. */
function TitleArt({ uniform, loaded }: { uniform: IUniform<Texture | null>; loaded: { current: boolean } }) {
  const cached = useLoader(TextureLoader, TITLE_ART.src);
  // Our own copy (sharing the image) to configure and release; the cache's stays untouched.
  const texture = useMemo(() => {
    const t = cached.clone();
    t.colorSpace = NoColorSpace;
    t.anisotropy = 8;
    return t;
  }, [cached]);
  useEffect(() => {
    uniform.value = texture;
    loaded.current = true;
    return () => {
      loaded.current = false;
      uniform.value = null;
      texture.dispose();
    };
  }, [uniform, loaded, texture]);
  return null;
}

/** A failed artwork request leaves the title in its plain chrome instead of failing the scene. */
class ArtBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("Title artwork failed to load; drawing the plain chrome.", error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The film's title, a 3D model in chrome and green, held low in the frame in
 * front of the camera. It tilts toward the pointer so the bevels catch the light.
 */
export function DoomsdayTitle() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const mesh = useRef<Mesh>(null);
  const show = useRef(0);
  const artLoaded = useRef(false);
  const settled = useRef(-1);
  const geometry = useMemo(createTitleGeometry, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: titleVertex,
        fragmentShader: titleFragment,
        // Opaque, but drawn with the see-through layers so it can be ordered after the mist.
        transparent: true,
        uniforms: {
          uNoise: noiseUniform(),
          uReveal: sceneUniforms.uReveal,
          uDark: sceneUniforms.uDark,
          uHalo: sceneUniforms.uHalo,
          uShow: { value: 0 },
          uGlint: { value: -1 },
          uArt: { value: null },
          uArtOn: { value: 0 },
        },
      }),
    [],
  );
  const shadowGeometry = useMemo(() => new PlaneGeometry(TITLE_SIZE.width + 70, TITLE_SIZE.height + 70), []);
  const shadow = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: titleShadowVertex,
        fragmentShader: titleShadowFragment,
        transparent: true,
        depthWrite: false,
        uniforms: { uReveal: sceneUniforms.uReveal, uShow: material.uniforms.uShow, uArt: material.uniforms.uArt, uArtOn: material.uniforms.uArtOn },
      }),
    [material],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      shadowGeometry.dispose();
      shadow.dispose();
    },
    [geometry, material, shadowGeometry, shadow],
  );
  const reduced = useMemo(() => (typeof window === "undefined" ? null : window.matchMedia("(prefers-reduced-motion: reduce)")), []);

  useFrame((_, rawDelta) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(rawDelta, 1 / 20);
    const still = reduced?.matches ?? false;
    const { live, ready } = useSceneStore.getState();

    // With the scroll film, scroll brings it in; without, it sweeps in once the scene is up.
    if (SCROLL_FILM) {
      const target = live ? MathUtils.clamp((scroll.t - TITLE_FROM) / TITLE_ARRIVE, 0, 1) : 0;
      show.current = still ? target : MathUtils.damp(show.current, target, 9, dt);
    } else if (live) {
      show.current = still ? 1 : Math.min(1, show.current + dt / SWEEP);
    }
    const s = ease(show.current);
    material.uniforms.uShow.value = s;
    settled.current = s >= 0.999 ? Math.max(0, settled.current) + dt : -1;
    material.uniforms.uGlint.value = still ? -1 : settled.current;
    // The artwork fades in over the plain chrome rather than popping, should it arrive late.
    const art = material.uniforms.uArtOn;
    art.value = still ? (artLoaded.current ? 1 : 0) : MathUtils.damp(art.value, artLoaded.current ? 1 : 0, 5, dt);
    // Drawn until the shaders are compiled, then only once it starts to arrive.
    m.visible = !ready || s > 0.001;

    // Sized to the frame: wide on landscape screens, almost edge to edge on phones.
    const halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * DEPTH;
    const halfW = halfH * camera.aspect;
    const portrait = camera.aspect < 1;
    const scale = Math.min((2 * halfW * (portrait ? 0.88 : 0.46)) / TITLE_SIZE.width, (2 * halfH * 0.3) / TITLE_SIZE.height);
    const y = -halfH + 2 * halfH * (portrait ? 0.1 : 0.075) + (TITLE_SIZE.height * scale) / 2;

    // Camera space to world: it rides with the lens, so it stays put in the frame.
    camera.updateMatrixWorld();
    m.position.set(0, y, -DEPTH).applyMatrix4(camera.matrixWorld);
    m.quaternion.copy(camera.quaternion);
    const t = sceneUniforms.uTime.value;
    const sway = still ? 0 : 1;
    m.rotateY(pointerState.x * 0.2 + Math.sin(t * 0.37) * 0.025 * sway);
    m.rotateX(-pointerState.y * 0.12 + Math.sin(t * 0.5) * 0.018 * sway);
    m.scale.setScalar(scale);
  });

  return (
    <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={TITLE_ORDER}>
      {/* Behind the letters: the artwork's darkness and glow around them. */}
      <mesh geometry={shadowGeometry} material={shadow} position={[0, 0, -4]} frustumCulled={false} renderOrder={SHADOW_ORDER} />
      {/* Loads in the background: the title only appears once the scene is up. */}
      <ArtBoundary>
        <Suspense fallback={null}>
          <TitleArt uniform={material.uniforms.uArt} loaded={artLoaded} />
        </Suspense>
      </ArtBoundary>
    </mesh>
  );
}
