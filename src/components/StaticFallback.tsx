import { SHOW_LOKI } from "@/lib/stage";
import { TitleMark } from "./TitleMark";

const DESCRIPTION = SHOW_LOKI
  ? "A two-horned figure in a long coat, seen from behind, gripping fans of black cable in both fists against green light."
  : "A hooded figure in a steel mask and green cloak, arms crossed, standing in dark water under a shaft of green light, his eyes glowing red. Behind him rise three hooded witches in metal masks, in green, red and blue, the red one above him. Below him hangs the Avengers: Doomsday title in brushed chrome and green.";

/** Shown when WebGL 2 is missing or the context is lost. */
export function StaticFallback() {
  return (
    <div className={`still relative min-h-svh ${SHOW_LOKI ? "" : "still-rival"}`} role="img" aria-label={DESCRIPTION}>
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-6 sm:p-10">
        {SHOW_LOKI && <TitleMark live={false} />}
        <p className="on-scene max-w-xs text-sm leading-snug text-mist">This is a still image. The moving scene needs WebGL 2, which isn&rsquo;t available in this browser.</p>
      </div>
    </div>
  );
}
