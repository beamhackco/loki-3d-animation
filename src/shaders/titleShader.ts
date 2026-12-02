import { TITLE, TITLE_ART, TITLE_CENTER, TITLE_PART } from "@/lib/titleGeometry";
import { commonGLSL } from "./common";

const f = (n: number) => n.toFixed(4);

/** Texture coordinate of the projected artwork over a traced-image pixel. */
const artUv = /* glsl */ `
  vec2 artUv(vec2 px) {
    vec2 a = ${f(TITLE_ART.scale)} * px + vec2(${f(TITLE_ART.x)}, ${f(TITLE_ART.y)});
    return vec2(a.x / ${f(TITLE_ART.width)}, 1.0 - a.y / ${f(TITLE_ART.height)});
  }
`;

export const titleVertex = /* glsl */ `
  attribute float aPart;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec3 vNormalW;
  varying vec3 vNormalL;
  varying vec3 vUpW;
  varying float vPart;

  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vUpW = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
    vWorld = w.xyz;
    vLocal = position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vNormalL = normal;
    vPart = aPart;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const titleFragment = /* glsl */ `
  ${commonGLSL}
  uniform sampler2D uNoise;
  uniform float uReveal;
  uniform float uDark;
  uniform float uHalo;
  /** 0 to 1: the title arriving from the left. */
  uniform float uShow;
  /** Seconds since it arrived, for the glint that crosses it; below 0, no glint. */
  uniform float uGlint;
  uniform sampler2D uArt;
  uniform float uArtOn;
  varying vec3 vWorld;
  varying vec3 vLocal;
  varying vec3 vNormalW;
  varying vec3 vNormalL;
  varying vec3 vUpW;
  varying float vPart;

  bool is(float part, float id) { return abs(part - id) < 0.5; }
  ${artUv}

  float seg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }

  void main() {
    // Pixel of the traced artwork under this point.
    vec2 px = vec2(vLocal.x + ${f(TITLE_CENTER.x)}, ${f(TITLE_CENTER.y)} - vLocal.y);
    float across = (px.x - ${f(TITLE.left)}) / ${f(TITLE.right - TITLE.left)};

    // It arrives from the left along a ragged front that burns emerald.
    float wisp = texture2D(uNoise, px * vec2(0.012, 0.03)).a - 0.5;
    float m = across + (px.y - ${f(TITLE_CENTER.y)}) * 0.0016 + wisp * 0.09;
    float front = uShow * 1.3 - 0.15;
    if (m > front) discard;
    float edge = (1.0 - smoothstep(0.0, 0.05, front - m)) * step(uShow, 0.999);

    float part = floor(vPart + 0.5);
    bool green = is(part, ${f(TITLE_PART.green)});
    bool red = is(part, ${f(TITLE_PART.red)});
    bool white = is(part, ${f(TITLE_PART.white)});

    // Faces look at the viewer; the bevels and walls fall away from them.
    float facing = vNormalL.z;
    float face = smoothstep(0.985, 0.999, facing);
    float wall = 1.0 - smoothstep(0.08, 0.3, facing);
    float bevel = (1.0 - face) * (1.0 - wall);

    // Finely brushed along the letters, with the darker tarnish of the artwork.
    float brush = texture2D(uNoise, vec2(px.x * 0.002, px.y * 0.9)).g - 0.5;
    float tarnish = texture2D(uNoise, px * 0.021).r - 0.5;
    vec3 N = normalize(vNormalW + vUpW * brush * 0.02 * face);
    vec3 V = normalize(cameraPosition - vWorld);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    vec3 R = reflect(-V, N);

    // The room it hangs in: the shaft of light behind, a cold key from above left.
    vec2 behind = backdropBehind(vWorld, cameraPosition);
    vec3 bg = ramp(bgBase(behind) * 0.62 * gather(behind, uDark));
    vec3 K = normalize(vec3(-0.45, 0.72, 0.55));
    float key = clamp(dot(N, K), 0.0, 1.0);
    float spec = pow(max(dot(R, K), 0.0), 36.0);

    // Chrome mirrors a pale sky over a dark floor with a hot line between. The
    // horizon is set across each line of lettering; tilting moves it up and down.
    float tilt = (R.y + 0.17) * 1.6;
    float rowBig = clamp((px.y - 51.0) / 54.0, -0.4, 1.4);
    float rowSmall = (px.y - 111.5) / 13.5;
    float h = (green ? rowSmall : rowBig) - 0.5 + tilt;
    vec3 sky = mix(lin(vec3(150.0, 166.0, 164.0)), lin(vec3(226.0, 236.0, 234.0)), smoothstep(0.0, 0.5, -h));
    vec3 floor_ = mix(lin(vec3(36.0, 50.0, 44.0)), lin(vec3(128.0, 146.0, 140.0)), smoothstep(0.06, 0.55, h));
    vec3 studio = mix(floor_, sky, smoothstep(-0.02, 0.02, -h));
    studio += lin(vec3(245.0, 252.0, 248.0)) * gauss(h + 0.012, 0.025) * 0.7;
    float small = 1.0 - smoothstep(0.1, 0.95, rowSmall);

    vec3 col;
    if (green) {
      // Emerald enamel, saturated like the artwork, with its own green horizon.
      vec3 base = mix(lin(vec3(8.0, 92.0, 26.0)), lin(vec3(64.0, 214.0, 84.0)), small);
      col = base * (0.7 + 0.4 * key) + lin(vec3(150.0, 255.0, 165.0)) * gauss(h + 0.012, 0.05) * 0.35;
      col += lin(vec3(200.0, 255.0, 210.0)) * spec * 0.4;
    } else if (red) {
      col = mix(lin(vec3(150.0, 14.0, 22.0)), lin(vec3(214.0, 30.0, 40.0)), 1.0 - smoothstep(34.0, 46.0, px.y)) * (0.6 + 0.5 * key);
      col += studio * 0.1 + lin(vec3(255.0, 220.0, 220.0)) * spec * 0.3;
    } else if (white) {
      col = lin(vec3(244.0, 240.0, 238.0)) * (0.72 + 0.3 * key);
    } else {
      // Brushed steel: the studio mirrored in it, tarnished, with the room's green in the floor.
      col = studio * (0.72 + 0.38 * key) * (1.0 + tarnish * 0.45 + brush * 0.08);
      col += bg * 0.1 * (1.0 - smoothstep(-0.05, 0.05, -h));
      col += lin(vec3(236.0, 244.0, 240.0)) * spec * 1.1;
    }

    // Bevels burn green, brightest where they face up and to the left; red and white stay themselves.
    vec2 out2 = vNormalL.xy / max(length(vNormalL.xy), 1e-4);
    float lit = clamp(dot(out2, normalize(vec2(-0.55, 0.85))) * 0.5 + 0.5, 0.0, 1.0);
    vec3 glow = lin(vec3(96.0, 236.0, 120.0)) * (0.35 + 1.05 * lit * lit);
    if (red) glow = lin(vec3(120.0, 14.0, 20.0)) * (0.5 + 0.6 * lit);
    if (white) glow = col;
    col = mix(col, glow + studio * 0.2, bevel);
    // Walls are in their own shadow, with the backlight catching the rims.
    float rim = pow(1.0 - ndv, 3.0);
    col = mix(col, lin(vec3(4.0, 20.0, 8.0)) + bg * 0.9 * rim, wall);

    // The arrowhead is cut into the A's leg: two grooves meeting at its point.
    float groove = min(seg(px, vec2(79.2, 81.0), vec2(92.6, 92.5)), seg(px, vec2(92.6, 92.5), vec2(79.2, 104.2)));
    float cut = (1.0 - smoothstep(0.3, 0.8, groove)) * face * step(px.x, 94.0) * step(76.0, px.x);
    col = mix(col, lin(vec3(5.0, 30.0, 10.0)), cut * 0.9);
    col += lin(vec3(80.0, 220.0, 100.0)) * gauss(groove - 0.95, 0.35) * face * step(px.x, 94.0) * step(76.0, px.x) * 0.5;

    // The supplied artwork, projected straight on from the front: every face,
    // bevel and wall shows what the image has under it. It carries the weathered
    // steel, the grime, the grooves and the green edges; the model adds depth:
    // light that shifts as it tilts, facets on the bevels, shade on the walls.
    vec3 art = pow(texture2D(uArt, artUv(px)).rgb, vec3(2.2));
    bool metal = !red && !white;
    vec3 painted = art * (0.82 + 0.4 * key) * (metal ? 1.0 + 0.22 * gauss(h, 0.22) : 1.0);
    if (metal) painted += lin(vec3(236.0, 244.0, 240.0)) * spec * (green ? 0.3 : 0.7);
    painted = mix(painted, art * (0.5 + 0.95 * key) * 1.3 + glow * 0.1, bevel);
    painted = mix(painted, art * 0.3 + lin(vec3(4.0, 20.0, 8.0)) + bg * 0.9 * rim, wall);
    col = mix(col, painted, uArtOn);

    // Every so often a glint runs across the steel, the first as it settles.
    if (uGlint >= 0.0 && !red && !white) {
      float phase = mod(uGlint, 9.0);
      float at = mix(-0.25, 1.25, phase / 1.5);
      float band = gauss(across + (px.y - ${f(TITLE_CENTER.y)}) * 0.004 - at, 0.035) * step(phase, 1.5);
      col += lin(vec3(240.0, 255.0, 244.0)) * band * (green ? 0.6 : 1.1) * (0.4 + 0.6 * face);
    }

    // A breath of the room's light over everything, and the arriving edge.
    col = mix(col, bg, 0.035) * (0.7 + 0.3 * uHalo);
    col += lin(vec3(90.0, 240.0, 120.0)) * edge * 1.6;

    gl_FragColor = vec4(col * uReveal, 1.0);
  }
`;

/** A soft dark halo behind the letters, as in the artwork, so they hold against the light. Unshifted, so the artwork's glow lines up. */
export const titleShadowFragment = /* glsl */ `
  ${commonGLSL}
  uniform float uReveal;
  uniform float uShow;
  uniform sampler2D uArt;
  uniform float uArtOn;
  varying vec3 vLocal;
  ${artUv}

  float box(vec2 p, vec2 a, vec2 b, float r) {
    vec2 q = abs(p - (a + b) * 0.5) - ((b - a) * 0.5 - r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 px = vec2(vLocal.x + ${f(TITLE_CENTER.x)}, ${f(TITLE_CENTER.y)} - vLocal.y);
    // The letters' outline, roughly: the ring and the A, the word, the rules and DOOMSDAY, the badge.
    float d = length(px - vec2(71.7, 80.1)) - 42.0;
    d = min(d, box(px, vec2(31.0, 29.0), vec2(93.0, 129.0), 6.0));
    d = min(d, box(px, vec2(93.0, 50.0), vec2(301.0, 106.0), 4.0));
    d = min(d, box(px, vec2(99.0, 106.0), vec2(289.0, 130.0), 3.0));
    d = min(d, box(px, vec2(157.0, 34.0), vec2(209.0, 46.5), 2.0));
    float a = 0.72 * (1.0 - smoothstep(-4.0, 18.0, d));
    // With the artwork, the halo follows its letters: a deep mip level is the artwork blurred.
    float near = dot(textureLod(uArt, artUv(px), 5.6).rgb, vec3(0.3333));
    a = mix(a, 0.82 * smoothstep(0.01, 0.09, near), uArtOn);
    // It arrives with the letters.
    float across = (px.x - ${f(TITLE.left)}) / ${f(TITLE.right - TITLE.left)};
    a *= smoothstep(-0.08, 0.12, uShow * 1.3 - 0.15 - across);
    // With the artwork, its own darkness and green glow surround the letters.
    vec3 c = mix(lin(vec3(2.0, 8.0, 3.0)), pow(texture2D(uArt, artUv(px)).rgb, vec3(2.2)), uArtOn);
    gl_FragColor = vec4(c, a * uReveal);
  }
`;

export const titleShadowVertex = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
