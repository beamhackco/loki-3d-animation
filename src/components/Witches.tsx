"use client";

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { DoubleSide, MathUtils, NoColorSpace, ShaderMaterial, TextureLoader, Vector3, Vector4, type Group, type IUniform, type Mesh, type Texture } from "three";
import { noiseUniform, sceneUniforms, shot } from "@/lib/sceneUniforms";
import { floorY } from "@/lib/space";
import { createWitchGeometry, witchUnit } from "@/lib/witchGeometry";
import { ATLAS, WITCHES, type WitchTrace } from "@/lib/witchOutlines";
import { useSceneStore } from "@/store/sceneStore";
import { witchFragment, witchVertex } from "@/shaders/witchShader";

const ART = "/witches-art.webp";

/** Where the camera rests at the end of the film; they face it. */
const FACE = { x: 0.55, z: -2.3 };

interface Place {
  x: number;
  /** Hem height above the water. */
  lift: number;
  scale: number;
}

/**
 * Where each stands. The backdrop is a wall at z = -6.4 that hides anything
 * past it, so they stand in front of it, scaled down: from the camera, a figure
 * half as far and half as tall covers the same pixels as one twice as far back.
 * Read from the camera they rise behind Doom, the red one above him on the
 * higher ground, the others either side, their hems lost in the mist. On tall
 * screens Doom fills the width, so the other two close in above his shoulders.
 * Solved against the camera at rest at the end of the film.
 */
const PLACES: Record<WitchTrace["id"], { z: number; wide: Place; tall: Place; tint: [number, number, number] }> = {
  green: { z: -6.2, wide: { x: -1.09, lift: 1.21, scale: 0.584 }, tall: { x: -0.48, lift: 1.52, scale: 0.535 }, tint: [10, 30, 18] },
  red: { z: -6.3, wide: { x: -0.08, lift: 1.71, scale: 0.517 }, tall: { x: -0.06, lift: 1.665, scale: 0.574 }, tint: [40, 14, 10] },
  blue: { z: -6.2, wide: { x: 0.88, lift: 1.25, scale: 0.541 }, tall: { x: 0.38, lift: 1.53, scale: 0.517 }, tint: [14, 14, 40] },
};

/** The cut-outs from the poster, projected onto all three once they arrive. */
function WitchArt({ uniform, on }: { uniform: IUniform<Texture | null>; on: IUniform<number> }) {
  const cached = useLoader(TextureLoader, ART);
  const texture = useMemo(() => {
    const t = cached.clone();
    t.colorSpace = NoColorSpace;
    t.anisotropy = 4;
    return t;
  }, [cached]);
  useEffect(() => {
    uniform.value = texture;
    on.value = 1;
    return () => {
      on.value = 0;
      uniform.value = null;
      texture.dispose();
    };
  }, [uniform, on, texture]);
  return null;
}

/** A failed artwork request leaves them as plain cloaked shapes instead of failing the scene. */
class ArtBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("Witches artwork failed to load; drawing the plain sculpts.", error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The three witches from the supplied poster, behind the rival. One mesh each. */
export function Witches() {
  const group = useRef<Group>(null);
  const meshes = useRef<(Mesh | null)[]>([]);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const art = useMemo<IUniform<Texture | null>>(() => ({ value: null }), []);
  const artOn = useMemo<IUniform<number>>(() => ({ value: 0 }), []);
  const figures = useMemo(
    () =>
      WITCHES.map((w, k) => {
        const cell = ATLAS.cells[k];
        const place = PLACES[w.id];
        const material = new ShaderMaterial({
          vertexShader: witchVertex,
          fragmentShader: witchFragment,
          // See-through only at the hems, where they fade into the mist; the mist layers still draw over them.
          transparent: true,
          // Both sides, so the surface that faces the camera draws whichever way the sculpt is wound.
          side: DoubleSide,
          uniforms: {
            uNoise: noiseUniform(),
            uTime: sceneUniforms.uTime,
            uHalo: sceneUniforms.uHalo,
            uReveal: sceneUniforms.uReveal,
            uPresence: sceneUniforms.uRival,
            uDark: sceneUniforms.uDark,
            uArt: art,
            uArtOn: artOn,
            uFrame: { value: new Vector3(w.axis, w.hem, witchUnit(w)) },
            uCell: { value: new Vector4(cell.x0, cell.y0, cell.ax, cell.ay) },
            uTint: { value: new Vector3(...place.tint.map((c) => (c / 255) ** 2.2)) },
            uPhase: { value: k * 2.1 },
          },
        });
        return { id: w.id, geometry: createWitchGeometry(w), material, place };
      }),
    [art, artOn],
  );
  useEffect(
    () => () => {
      for (const f of figures) {
        f.geometry.dispose();
        f.material.dispose();
      }
    },
    [figures],
  );

  // Between the two arrangements by the screen's shape, as the camera opens its lens for portrait.
  useEffect(() => {
    const portrait = MathUtils.clamp((1.35 - aspect) / 0.9, 0, 1);
    figures.forEach(({ place }, k) => {
      const m = meshes.current[k];
      if (!m) return;
      const x = MathUtils.lerp(place.wide.x, place.tall.x, portrait);
      m.position.set(x, floorY(place.z) + MathUtils.lerp(place.wide.lift, place.tall.lift, portrait), place.z);
      m.rotation.set(0, Math.atan2(FACE.x - x, FACE.z - place.z), 0);
      m.scale.setScalar(MathUtils.lerp(place.wide.scale, place.tall.scale, portrait));
    });
  }, [aspect, figures]);

  useFrame(() => {
    // In the scene until the shaders are compiled, then only drawn once they start to form.
    if (group.current && useSceneStore.getState().ready) group.current.visible = shot.rival > 0.001;
  });

  return (
    <group ref={group}>
      {figures.map(({ id, geometry, material }, k) => (
        <mesh key={id} ref={(m) => void (meshes.current[k] = m)} geometry={geometry} material={material} frustumCulled={false} />
      ))}
      {/* Loads in the background: they only appear near the end of the film. */}
      <ArtBoundary>
        <Suspense fallback={null}>
          <WitchArt uniform={art} on={artOn} />
        </Suspense>
      </ArtBoundary>
    </group>
  );
}
