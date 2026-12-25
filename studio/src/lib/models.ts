/** The video models the studio can use. To add a new one, add a line here (and a provider if the company is new). */
export type ProviderId = "deepseek" | "meta" | "minimax" | "wavespeed" | "google" | "runpod" | "fish" | "openrouter" | "blender" | "flimza" | "comfy" | "practice";

export type VideoModel = {
  id: string;
  name: string;
  provider: ProviderId;
  apiModel: string;
  resolution: string;
  usdPerSecond: number;
  usdPerPicture: number;
  minSeconds: number;
  maxSeconds: number;
  maxPictures: number;
  maxVoices: number;
  about: string;
};

export const MODELS: VideoModel[] = [
  { id: "practice", name: "Practice", provider: "practice", apiModel: "practice", resolution: "480p", usdPerSecond: 0, usdPerPicture: 0, minSeconds: 1, maxSeconds: 30, maxPictures: 20, maxVoices: 0, about: "Free stand-in. Shows your pictures, not a real video." },
  { id: "blender", name: "Blender", provider: "blender", apiModel: "blender", resolution: "720p", usdPerSecond: 0, usdPerPicture: 0, minSeconds: 2, maxSeconds: 15, maxPictures: 0, maxVoices: 0, about: "Free, on this computer. Places, weather and effects, without people." },
  { id: "muse-video-2", name: "Muse Video 2", provider: "meta", apiModel: "muse-video-2.0", resolution: "720p", usdPerSecond: 0.08, usdPerPicture: 0, minSeconds: 4, maxSeconds: 30, maxPictures: 20, maxVoices: 5, about: "Best acting for the price, with speech." },
  { id: "h3-lite", name: "MiniMax H3 Lite", provider: "minimax", apiModel: "MiniMax-H3-Lite", resolution: "768P", usdPerSecond: 0.04, usdPerPicture: 0.02, minSeconds: 4, maxSeconds: 15, maxPictures: 9, maxVoices: 3, about: "Cheapest, for simple shots. Can miss details." },
  { id: "h3-highspeed", name: "MiniMax H3 Highspeed", provider: "minimax", apiModel: "MiniMax-H3-Highspeed", resolution: "768P", usdPerSecond: 0.06, usdPerPicture: 0.03, minSeconds: 4, maxSeconds: 15, maxPictures: 9, maxVoices: 3, about: "Balance of price and quality, with speech." },
  { id: "h3", name: "MiniMax H3", provider: "minimax", apiModel: "MiniMax-H3", resolution: "768P", usdPerSecond: 0.08, usdPerPicture: 0.04, minSeconds: 4, maxSeconds: 15, maxPictures: 9, maxVoices: 3, about: "The full H3, for important shots." },
  { id: "happywan", name: "HappyWan", provider: "openrouter", apiModel: "alibaba/happywan", resolution: "720p", usdPerSecond: 0.1, usdPerPicture: 0, minSeconds: 2, maxSeconds: 45, maxPictures: 12, maxVoices: 0, about: "Newest from Alibaba. Long shots up to 45 seconds, with sound." },
  { id: "happywan-draft", name: "HappyWan draft", provider: "openrouter", apiModel: "alibaba/happywan", resolution: "480p", usdPerSecond: 0.05, usdPerPicture: 0, minSeconds: 2, maxSeconds: 45, maxPictures: 12, maxVoices: 0, about: "The same model in a smaller picture, at half the price." },
  { id: "comfy", name: "My ComfyUI", provider: "comfy", apiModel: "comfy", resolution: "720p", usdPerSecond: 0.03, usdPerPicture: 0, minSeconds: 2, maxSeconds: 20, maxPictures: 4, maxVoices: 0, about: "Your own workflow on a rented card. The price is a guess until the card is done, then the real one is counted." },
];

export const PICTURE_USD = 0.01; // Muse Image 2, per picture

export function getModel(id: string) {
  const m = MODELS.find((x) => x.id === id);
  if (!m) throw new Error("That model is not in the studio");
  return m;
}

export const clampSeconds = (m: VideoModel, s: number) => Math.min(m.maxSeconds, Math.max(m.minSeconds, Math.round(s) || m.minSeconds));

/** Costs nothing, so it says nothing about the price of real clips. */
export const isFree = (m: VideoModel) => m.usdPerSecond === 0;

/** List price of one try, counting every reference picture. */
export const priceOf = (m: VideoModel, seconds: number, pictures: number) =>
  Math.round((m.usdPerSecond * clampSeconds(m, seconds) + m.usdPerPicture * Math.min(pictures, m.maxPictures)) * 1e4) / 1e4;

export const PROVIDERS: { id: Exclude<ProviderId, "practice" | "blender" | "comfy">; name: string; use: string; page: string }[] = [
  { id: "meta", name: "Meta Model API", use: "Muse Video 2, and pictures of characters and locations", page: "https://dev.meta.ai" },
  { id: "minimax", name: "MiniMax", use: "H3 video, for cheaper shots", page: "https://platform.minimax.io" },
  { id: "openrouter", name: "OpenRouter", use: "HappyWan video", page: "https://openrouter.ai/settings/keys" },
  { id: "deepseek", name: "DeepSeek", use: "The writing team, episode plans and subtitle translations", page: "https://platform.deepseek.com" },
  { id: "wavespeed", name: "WaveSpeed", use: "Background sound, effects, lip-sync and sharpening to 1080p. Also music when Google is not connected.", page: "https://wavespeed.ai/accesskey" },
  { id: "fish", name: "Fish Audio", use: "The locked voices, when a voice drifts from shot to shot", page: "https://fish.audio/app/api-keys" },
  { id: "google", name: "Google Gemini", use: "Music and themes", page: "https://aistudio.google.com" },
  { id: "runpod", name: "RunPod", use: "Rented graphics cards, and your own ComfyUI workflows", page: "https://console.runpod.io/user/settings" },
  { id: "flimza", name: "Flimza Theater Suite", use: "Sends finished episodes to the site as drafts. The key is STUDIO_IMPORT_SECRET from the site.", page: "https://vercel.com/dashboard" },
];
