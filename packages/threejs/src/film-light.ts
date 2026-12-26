import { EYE_MESOPIC, eyeLit } from './scene.js';
import { waterFrame } from './water-surface.js';
import { windowFrame } from './window-glass.js';

const smooth = (value: number): number => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

/**
 * What the film look (`createFilmLookPlugin`) is told about the light of the picture now drawn: by the hour of the
 * scene the adapter was last given, and by the lamps about its eye.
 */
export function filmLight() {
  // How low the sun is: the sun itself, by its height in degrees (the fourth of the numbers the windows go by), and
  // not the light of the scene, which after dark is the moon's.
  const low = (): number => {
    const degrees = windowFrame.night.value.w, up = degrees < 90 ? Math.sin(degrees * Math.PI / 180) : waterFrame.sun.value.y;
    return 1 - smooth((up - 0.1) / 0.4);
  };
  // How much of the day is left: 1 under the sun, 0 once it is down and there is only the sky, the moon and the lamps.
  // (By where the sun is, not by how strong it is on the ground. A sun on the horizon is weak there and red, and the sky and
  // every cloud above the ground is ablaze with it: that is a sunset, and it is exposed for as a day is. It is dusk once the
  // sun is down, and night when it is six degrees down.)
  // (The sun, not the moon that lights the scene after it: how dark it is out is what the windows go by too.)
  const day = (): number => smooth((1 - windowFrame.night.value.x) / 0.46);
  // How far the dusk has gone toward night: 0 until the sun is six degrees down, 1 when it is thirteen down.
  const deep = (): number => smooth((-6 - windowFrame.night.value.w) / 7);
  return {
    golden: (): number => low() * day(),
    daylight: (): number => (1 - low()) * day(),
    // After sunset the exposure follows the light down, as a camera's does, and aims lower as it goes, so that dusk
    // is dusk and night does not come out looking like day: it may open six times by the end of dusk and twelve
    // times by night, for a picture a quarter as bright as a day's. That is enough for a moonlit night to be seen
    // by, and leaves a night with no moon very nearly black, which it is.
    // (And a low sun is exposed for more brightly than a high one: its light is the picture, and it is let fill it.)
    open: (): number => 1.15 + 0.55 * day() + 1.5 * low() * day() + (1 - day()) * (4.85 + 6 * deep()),
    key: (): number => 0.075 + 0.105 * day() + 0.24 * low() * day() + (1 - day()) * (0.035 - 0.07 * deep()),
    // By night part of the picture is what an eye in the dark sees of it. An eye that stands among lamps is not in the
    // dark: it is used to them, and what is dim beside them keeps most of its colour.
    night: (): number => 0.7 * deep() * (1 - (1 - EYE_MESOPIC) * eyeLit.value),
  };
}
