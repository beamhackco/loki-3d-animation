import { WITCH_HEIGHT, WITCH_PART } from "@/lib/witchGeometry";
import { ATLAS, ATLAS_SCALE } from "@/lib/witchOutlines";
import { commonGLSL } from "./common";

const f = (n: number) => n.toFixed(5);

export const witchVertex = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  attribute float aPart;
  attribute vec3 aBillow; // motion weights: unused, breath, cloth
  attribute vec2 aShade;  // fold
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec3 vNormalW;
  varying vec3 vNormalL;
  varying float vPart;
  varying float vFold;

  void main() {
    vec3 p = position;
    // Slow breath, and the hems stirring in the draught off the water.
    float b = sin(uTime * 0.7 + uPhase);
    p.y += aBillow.y * 0.005 * b;
    p.x += aBillow.z * 0.022 * sin(uTime * 0.85 + p.y * 2.4 + uPhase);
    p.z += aBillow.z * 0.03 * sin(uTime * 0.7 + p.y * 1.9 + uPhase * 1.7);

    vec4 w = modelMatrix * vec4(p, 1.0);
    vLocal = position;
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vNormalL = normal;
    vPart = aPart;
    vFold = aShade.x;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const witchFragment = /* glsl */ `
  ${commonGLSL}
  uniform sampler2D uNoise;
  uniform sampler2D uArt;
  uniform float uArtOn;
  uniform float uTime;
  uniform float uHalo;
  uniform float uReveal;
  uniform float uPresence;
  uniform float uDark;
  /** This witch in the poster: axis, hem, local units per pixel. */
  uniform vec3 uFrame;
  /** Her cell in the atlas: poster origin, then atlas offset. */
  uniform vec4 uCell;
  /** Her cloak without the artwork. */
  uniform vec3 uTint;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec3 vNormalW;
  varying vec3 vNormalL;
  varying float vPart;
  varying float vFold;

  void main() {
    // Condenses out of the water mist from the ground up, as the rival does.
    float h = vLocal.y / ${f(WITCH_HEIGHT)};
    float wisp = texture2D(uNoise, vLocal.xy * vec2(2.4, 1.6) + vec2(0.0, -uTime * 0.05)).a;
    float m = h * 0.8 + (wisp - 0.5) * 0.24 + 0.1;
    float front = uPresence * 1.2 - 0.06;
    if (m > front) discard;
    float forming = 1.0 - smoothstep(0.0, 0.05, front - m);

    bool metal = abs(vPart - ${f(WITCH_PART.mask)}) < 0.5;

    // The poster, projected straight on from the front and trimmed to her outline.
    vec2 img = vec2(uFrame.x + vLocal.x / uFrame.z, uFrame.y - vLocal.y / uFrame.z);
    vec2 at = (img - uCell.xy) * ${f(ATLAS_SCALE)} + uCell.zw;
    vec4 art = texture2D(uArt, vec2(at.x / ${f(ATLAS.width)}, 1.0 - at.y / ${f(ATLAS.height)}));
    if (uArtOn > 0.5 && art.a < 0.3 && vNormalL.z > -0.3) discard;

    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormalW);
    // Only the side of the sculpt that faces the camera: the far wall would show through the fading hem.
    if (dot(N, V) < -0.02) discard;
    float grain = texture2D(uNoise, vLocal.xy * 5.0).b - 0.5;
    if (!metal) N = normalize(N + vec3(grain * 0.12, grain * 0.08, 0.0));
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float ao = mix(0.55, 1.1, clamp(vFold * 0.5 + 0.5, 0.0, 1.0));

    vec2 behind = backdropBehind(vWorld, cameraPosition);
    vec3 bg = ramp(bgBase(behind) * 0.62 * gather(behind, uDark));
    vec3 K = normalize(vec3(-0.5, 0.62, 0.6));
    float key = clamp(dot(N, K), 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float spec = pow(max(dot(R, K), 0.0), 22.0);
    float rim = pow(1.0 - ndv, 3.2) * clamp(abs(N.x) * 0.6 + clamp(N.y * 0.7 + 0.3, 0.0, 1.0), 0.0, 1.0);

    // Without the artwork: a plain cloak and a steel mask.
    vec3 col = metal
      ? lin(vec3(120.0, 116.0, 104.0)) * (0.3 + 0.9 * key) + lin(vec3(236.0, 240.0, 230.0)) * spec
      : uTint * (0.3 + 0.9 * key) * ao;

    // With it: the poster's own light and colour, the room's backlight on the rims,
    // and live glints across the metal masks as the camera moves.
    vec3 painted = pow(art.rgb, vec3(2.2)) * (0.92 + 0.28 * key) * mix(0.85, 1.05, ao);
    if (metal) painted += lin(vec3(236.0, 240.0, 228.0)) * spec * 0.2;
    painted += bg * 0.9 * rim * (0.55 + 0.45 * uHalo);
    col = mix(col, painted, uArtOn * smoothstep(0.3, 0.75, art.a));
    col += bg * 1.2 * rim * (1.0 - uArtOn);

    // Further back than the rival: more of the room's haze on them.
    col = mix(col, bg, clamp(0.08 + (1.0 - uPresence) * 0.4, 0.0, 1.0));
    // The cloaks dissolve into the mist toward the water, along a soft edge that drifts.
    float drift = texture2D(uNoise, vLocal.xy * vec2(1.1, 0.7) + vec2(uTime * 0.015, -uTime * 0.01)).g;
    float solid = smoothstep(0.06, 0.5, h + 0.14 * (drift - 0.5));
    if (solid < 0.01) discard;

    // The forming edge burns emerald, like the rival's.
    col += lin(vec3(70.0, 200.0, 80.0)) * forming * forming * 0.6 * step(0.001, 1.0 - uPresence);

    gl_FragColor = vec4(col * uReveal, solid);
  }
`;
