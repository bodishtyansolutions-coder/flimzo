/** List prices of everything that is not a video model, checked on 25 December 2026. */
export const EFFECT_USD = 0.0206; // Stable Audio 3 at WaveSpeed, any length
export const SONG_USD = 0.1; // Lyria 4 at Google
const ACE_USD = 0.0003; // ACE-Step 1.5 at WaveSpeed, a second
const LIPS_USD = 0.06; // InfiniteTalk 720p at WaveSpeed, a second
const SHARP_USD = 0.04; // SeedVR2 to 1080p at WaveSpeed, a second
const VOICE_USD = 50 / 1e6; // Drama 3 at Fish Audio, a byte of text

const billed = (seconds: number) => Math.max(3, Math.ceil(seconds - 0.001));
export const songPrice = (seconds: number, google: boolean) => (google ? SONG_USD : seconds * ACE_USD);
export const sharpPrice = (seconds: number) => billed(seconds) * SHARP_USD;
export const speechPrice = (text: string) => new TextEncoder().encode(text).length * VOICE_USD;
export const lipsPrice = (seconds: number) => billed(seconds) * LIPS_USD;
