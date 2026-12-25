/**
 * The director's choices for a shot. Anything left out is on Auto.
 * Every option carries its own words for the video model, so changing the model never changes the choices.
 */
export type Light = { angle: number; height: "low" | "eye" | "high" | "top"; color: string; power: number; soft: number };
export type Lighting = { id: string; name: string; lights: Light[] };
export type Palette = { id: string; name: string; colors: string[] };
export type Feeling = { id: string; level: 1 | 2 | 3 };
export type Direction = {
  genre?: string; era?: string; tempo?: string;
  camera?: string; lens?: string; focal?: string; aperture?: string; frame?: string; angle?: string;
  move?: string; speed?: string;
  palette?: Palette; lighting?: Lighting;
  sound?: string;
  feelings?: Record<string, Feeling>;
};
export type Option = { id: string; name: string; about: string; say: string };
const o = (id: string, name: string, about: string, say: string): Option => ({ id, name, about, say });

export const GENRES = [
  o("drama", "Drama", "Faces first, quiet tension", "a grounded drama: attention on faces, small reactions and silence, motivated camera"),
  o("dark-romance", "Dark romance", "Desire and danger", "a dark romance: closeness that feels dangerous, slow looks, warm skin against deep shadow"),
  o("romance", "Romance", "Soft and close", "a romance: soft light, gentle camera, the couple always close in the frame"),
  o("thriller", "Thriller", "Something is wrong", "a thriller: held-back information, uneasy framing, a camera that watches"),
  o("horror", "Horror", "Dread in the dark", "a horror film: dread before shock, empty space around people, darkness that hides something"),
  o("noir", "Noir", "Hard shadows, secrets", "a film noir: hard shadows, wet streets, smoke, faces half in the dark"),
  o("action", "Action", "Weight and speed", "an action film: clear geography, real weight and impact, camera moving with the body"),
  o("epic", "Epic", "Big and mythic", "an epic: vast scale, small people in large places, solemn movement"),
  o("fantasy", "Fantasy", "Old magic, made real", "a grounded fantasy: magic that looks physical, textured costumes and places"),
  o("scifi", "Science fiction", "Precise and strange", "science fiction: precise design, believable machines, cool order"),
  o("history", "Period", "True to its century", "a period film: accurate clothes, tools and rooms, natural light sources"),
  o("comedy", "Comedy", "Bright, timed", "a comedy: bright open framing, room for reactions, clean timing"),
];
export const ERAS = [
  o("medieval", "1400s", "Vlad's own century", "set in the 1400s, with nothing modern in view"),
  o("1600s", "1600s", "Candle and velvet", "set in the 1600s, with nothing modern in view"),
  o("victorian", "1890s", "Gaslight and fog", "set in the 1890s, with nothing modern in view"),
  o("1940s", "1940s", "Wartime", "set in the 1940s, clothes, cars and rooms of that decade"),
  o("1970s", "1970s", "Brown, gold, grain", "set in the 1970s, clothes, cars and rooms of that decade"),
  o("1980s", "1980s", "Neon and haze", "set in the 1980s, clothes, cars and rooms of that decade"),
  o("1990s", "1990s", "Plain and grainy", "set in the 1990s, clothes, cars and rooms of that decade"),
  o("2000s", "2000s", "Early digital", "set in the 2000s, clothes, phones and rooms of that decade"),
  o("today", "Today", "Present day", "set in the present day"),
];
/** `cap` is the longest a shot may run when a script is cut, in seconds. */
export const TEMPOS: (Option & { cap: number })[] = [
  { ...o("one-take", "One take", "No cuts at all", "One continuous take from start to end, no cuts."), cap: 60 },
  { ...o("slow", "Slow", "Long looks, few cuts", "Slow pace. Hold each shot for at least 4 seconds, few cuts."), cap: 12 },
  { ...o("lively", "Lively", "A new angle every few seconds", "Lively pace. A new angle about every 3 seconds, clean cuts."), cap: 7 },
  { ...o("frantic", "Frantic", "Fast cuts, high pressure", "Frantic pace. Hard cuts about every 1.5 seconds, high energy."), cap: 4 },
];
export const CAMERAS = [
  o("digital", "Cinema digital", "Clean, wide range of light", "shot on a modern digital cinema camera, clean image, soft highlights"),
  o("film35", "35 mm film", "Fine grain, rich colour", "shot on 35mm film, fine grain, rich colour, gentle highlights"),
  o("film16", "16 mm film", "Coarser, alive", "shot on 16mm film, visible grain, slightly soft, organic"),
  o("film8", "8 mm home film", "A memory", "shot on 8mm home film, heavy grain, flicker, faded colour, soft edges"),
  o("tape", "Old camcorder", "Tape, interlaced", "shot on a 1990s tape camcorder, video noise, smeared highlights, low detail"),
  o("phone", "Phone", "Somebody was there", "shot on a phone by a person present, small natural shake, everything in focus"),
  o("security", "Security camera", "Watched from above", "seen by a fixed security camera high in a corner, wide, low quality, almost no colour"),
];
export const LENSES = [
  o("clean", "Clean", "Sharp to the corners", "clean modern lens, sharp to the corners"),
  o("wide-screen", "Anamorphic", "Oval blur, long flares", "anamorphic lens, oval background blur, thin horizontal flares"),
  o("wide-screen-old", "Old anamorphic", "Bent edges, strong flares", "old anamorphic lens, bent edges, strong streak flares, uneven sharpness"),
  o("warm-old", "Warm vintage", "Low contrast, golden", "warm vintage lens, low contrast, golden flare, soft corners"),
  o("glow", "Glow", "Light bleeds red", "vintage lens with strong halation, bright lights bleed a red-orange glow"),
  o("dream", "Swirl", "Background turns", "old portrait lens, swirling background blur, sharp only in the centre"),
];
export const FOCALS = [
  o("18", "18 mm", "Very wide", "18mm, very wide, space feels large"),
  o("28", "28 mm", "Wide", "28mm, wide"),
  o("50", "50 mm", "Like the eye", "50mm, natural perspective"),
  o("85", "85 mm", "Portrait", "85mm portrait, flattering faces, close background"),
  o("135", "135 mm", "Long, flattened", "135mm, flattened distance, seen from far away"),
];
export const APERTURES = [
  o("1.4", "f/1.4", "Only the eyes sharp", "f/1.4, very shallow focus, background fully melted"),
  o("2.8", "f/2.8", "Soft background", "f/2.8, soft background"),
  o("5.6", "f/5.6", "Room readable", "f/5.6, the place stays readable behind the person"),
  o("11", "f/11", "Everything sharp", "f/11, deep focus, near and far both sharp"),
];
export const FRAMES = [
  o("detail", "Detail", "One thing: a ring, an eye", "extreme close-up on one detail"),
  o("close", "Close-up", "The face", "close-up of the face"),
  o("medium", "Medium", "Waist up", "medium shot, waist up"),
  o("full", "Full body", "Head to feet", "full shot, head to feet"),
  o("wide", "Wide", "Person in the place", "wide shot, the person small in the place"),
  o("shoulder", "Over the shoulder", "From behind the other", "over the shoulder of the other person"),
  o("two", "Two people", "Both faces", "two-shot, both faces visible"),
];
export const ANGLES = [
  o("eye", "Eye level", "Neutral", "at eye level"),
  o("low", "From below", "Power", "from a low angle, looking up"),
  o("high", "From above", "Weakness", "from a high angle, looking down"),
  o("top", "Straight down", "Seen by a god", "from directly overhead"),
  o("tilted", "Tilted", "Something is off", "with a tilted horizon"),
];
/** `path` draws the preview: background from/to, then person from/to, each as x%, y%, scale, turn. */
type Step = [number, number, number, number];
export type Move = Option & { group: string; path: [Step, Step, Step, Step] };
const still: Step = [0, 0, 1, 0];
const m = (group: string, id: string, name: string, about: string, say: string, ...path: [Step, Step, Step, Step]): Move => ({ group, path, ...o(id, name, about, say) });
export const MOVES: Move[] = [
  m("Still", "locked", "Locked", "Nothing moves but them", "static camera on a tripod", still, still, still, still),
  m("Still", "breathing", "Breathing", "Barely alive", "handheld, almost still, only slight breathing movement", [0, 0, 1.02, 0], [1, 1, 1.03, 0], [0, 0, 1.02, 0], [-1, -1, 1.03, 0]),
  m("Closer and away", "push-in", "Slow push in", "Tension grows", "slow push in towards the face", [0, 0, 1, 0], [0, 0, 1.12, 0], [0, 0, 1, 0], [0, 0, 1.5, 0]),
  m("Closer and away", "rush-in", "Rush in", "A shock", "very fast push in that stops at the face", [0, 0, 1, 0], [0, 0, 1.25, 0], [0, 0, 0.8, 0], [0, 0, 1.8, 0]),
  m("Closer and away", "pull-back", "Pull back", "Leaves them alone", "slow pull back, revealing the place around the person", [0, 0, 1.15, 0], [0, 0, 1, 0], [0, 0, 1.5, 0], [0, 0, 0.75, 0]),
  m("Closer and away", "zoom-in", "Zoom in", "1970s nerves", "optical zoom in, the camera itself does not move", [0, 0, 1, 0], [0, 0, 1.45, 0], [0, 0, 1, 0], [0, 0, 1.45, 0]),
  m("Closer and away", "zoom-out", "Zoom out", "The bigger picture", "optical zoom out, the camera itself does not move", [0, 0, 1.45, 0], [0, 0, 1, 0], [0, 0, 1.45, 0], [0, 0, 1, 0]),
  m("Closer and away", "vertigo", "Vertigo", "The world bends", "dolly zoom: the person stays the same size while the background stretches away", [0, 0, 1.5, 0], [0, 0, 1, 0], still, still),
  m("Side to side", "pan-left", "Pan left", "Turns to look", "camera turns left from a fixed point", [-9, 0, 1.2, 0], [9, 0, 1.2, 0], [-22, 0, 1, 0], [22, 0, 1, 0]),
  m("Side to side", "pan-right", "Pan right", "Turns to look", "camera turns right from a fixed point", [9, 0, 1.2, 0], [-9, 0, 1.2, 0], [22, 0, 1, 0], [-22, 0, 1, 0]),
  m("Side to side", "whip", "Whip", "Snaps to it", "whip pan with motion blur that lands on the person", [9, 0, 1.2, 0], [0, 0, 1.2, 0], [95, 0, 1, 0], [0, 0, 1, 0]),
  m("Side to side", "slide-left", "Slide left", "Glides past", "camera slides left on a track, things in front pass by", [-4, 0, 1.1, 0], [4, 0, 1.1, 0], [-24, 0, 1.05, 0], [24, 0, 1.05, 0]),
  m("Side to side", "slide-right", "Slide right", "Glides past", "camera slides right on a track, things in front pass by", [4, 0, 1.1, 0], [-4, 0, 1.1, 0], [24, 0, 1.05, 0], [-24, 0, 1.05, 0]),
  m("Up and down", "tilt-up", "Look up", "From feet to face", "camera tilts up from the feet to the face", [0, -9, 1.2, 0], [0, 4, 1.2, 0], [0, -40, 1.5, 0], [0, 8, 1.5, 0]),
  m("Up and down", "tilt-down", "Look down", "From face to hands", "camera tilts down from the face to the hands", [0, 4, 1.2, 0], [0, -9, 1.2, 0], [0, 8, 1.5, 0], [0, -40, 1.5, 0]),
  m("Up and down", "rise", "Rise", "Lifts off", "camera rises straight up", [0, -8, 1.2, 0], [0, 8, 1.2, 0], [0, -10, 1, 0], [0, 25, 1, 0]),
  m("Up and down", "sink", "Sink", "Comes down to them", "camera sinks straight down to the person's eye level", [0, 8, 1.2, 0], [0, -4, 1.2, 0], [0, 28, 1, 0], [0, 0, 1, 0]),
  m("Up and down", "crane-up", "Crane up and away", "The end of a scene", "crane shot rising up and back until the person is small", [0, -6, 1.25, 0], [0, 8, 1, 0], [0, 0, 1.3, 0], [0, 22, 0.45, 0]),
  m("Up and down", "crane-in", "Crane down to them", "The start of a scene", "crane shot coming down from high above to the person", [0, 8, 1, 0], [0, -4, 1.2, 0], [0, 22, 0.45, 0], [0, 0, 1.2, 0]),
  m("Around them", "orbit-left", "Circle left", "Trapped or in love", "camera circles slowly to the left around the person", [-9, 0, 1.2, 0], [9, 0, 1.2, 0], [2, 0, 1.05, 0], [-2, 0, 1.05, 0]),
  m("Around them", "orbit-right", "Circle right", "Trapped or in love", "camera circles slowly to the right around the person", [9, 0, 1.2, 0], [-9, 0, 1.2, 0], [-2, 0, 1.05, 0], [2, 0, 1.05, 0]),
  m("Around them", "fast-orbit", "Fast circle", "The world spins", "camera circles the person quickly, background streaking", [-9, 0, 1.25, -2], [9, 0, 1.25, 2], still, still),
  m("Around them", "frozen-orbit", "Frozen circle", "Time stops", "time is frozen: everyone and everything hangs still in the air while the camera circles", [-9, 0, 1.2, 0], [9, 0, 1.2, 0], [0, -4, 1, 0], [0, -4, 1, 0]),
  m("With them", "follow", "Follow behind", "Walks after them", "camera follows close behind the walking person", [0, 0, 1, 0], [0, 0, 1.35, 0], [1, 0, 1.15, 0], [-1, 0, 1.15, 0]),
  m("With them", "lead", "Lead in front", "They walk at us", "camera moves backwards in front of the walking person, face always visible", [0, 0, 1.35, 0], [0, 0, 1, 0], [-1, 0, 1.15, 0], [1, 0, 1.15, 0]),
  m("With them", "alongside", "Alongside", "Keeps pace", "camera moves beside the person at the same speed", [-9, 0, 1.2, 0], [9, 0, 1.2, 0], still, still),
  m("With them", "handheld", "Handheld", "In the middle of it", "handheld camera, natural shake, reacting a moment late", [-2, 1, 1.15, -1], [2, -1, 1.15, 1], [2, -1, 1.1, 0], [-2, 2, 1.12, 1]),
  m("With them", "body", "Fixed to the body", "Panic, drunk, drugged", "camera fixed to the person's body, face steady in the frame while the world swings", [-8, 3, 1.3, -6], [8, -3, 1.3, 6], [0, 0, 1.4, 0], [0, 0, 1.4, 0]),
  m("With them", "their-eyes", "Through their eyes", "We are them", "seen through the person's own eyes, their hands may enter the frame", [-4, 0, 1.15, 0], [4, -2, 1.25, 0], [0, 130, 1, 0], [0, 130, 1, 0]),
  m("Special", "through", "Through an opening", "Keyhole, window, door", "camera glides through a narrow opening and into the room", [0, 0, 0.7, 0], [0, 0, 1.3, 0], [0, 0, 0.35, 0], [0, 0, 1.1, 0]),
  m("Special", "reveal", "Reveal", "Somebody was there", "camera slides out from behind a dark object and reveals the person", [5, 0, 1.15, 0], [-3, 0, 1.15, 0], [85, 0, 1, 0], [0, 0, 1, 0]),
  m("Special", "machine", "Machine precise", "Impossible and smooth", "robot-arm camera: a fast, perfectly smooth curve that ends exactly on the face", [-8, 6, 1, -6], [0, 0, 1.2, 0], [-30, 24, 0.7, -14], [0, 0, 1.4, 0]),
  m("Special", "drone", "Drone", "Over the city", "drone flying forward and slowly upward over the place", [0, -8, 1, 0], [0, 6, 1.35, 0], [0, 10, 0.25, 0], [0, 30, 0.35, 0]),
  m("Special", "helicopter", "Helicopter", "Wide sweep", "helicopter shot, a wide fast sweep around the place from far away", [-9, 0, 1.2, -3], [9, 0, 1.2, 3], [-14, 14, 0.22, 0], [14, 14, 0.22, 0]),
  m("Special", "roll", "Roll", "Upside down", "camera rolls slowly around its own axis", [0, 0, 1.4, -14], [0, 0, 1.4, 14], [0, 0, 1.2, -14], [0, 0, 1.2, 14]),
];
export const SPEEDS = [
  o("slow", "Slow motion", "Every drop counts", "in slow motion"),
  o("ramp-down", "Fast, then slow", "Lands on the moment", "starts at normal speed, then drops into slow motion at the key moment"),
  o("ramp-up", "Slow, then fast", "Releases", "starts in slow motion, then snaps back to normal speed"),
  o("lapse", "Time passes", "Hours in seconds", "time-lapse, hours pass in seconds"),
];
export const SOUNDS = [
  o("no-music", "Voices, no music", "Best for editing later", "Sound: voices and natural sounds only. No background music."),
  o("music", "With music", "Score included", "Sound: voices, natural sounds and a fitting film score."),
  o("off", "Silent", "No sound at all", "No speech, no music, no sound."),
];
export const FEELINGS = [
  o("menace", "Menace", "", "quiet menace: still body, eyes that do not blink, a smile that does not reach them"),
  o("longing", "Longing", "", "longing: eyes stay on the other person, breath held, a hand that almost moves"),
  o("love", "Love", "", "love: soft eyes, relaxed mouth, leaning closer"),
  o("jealousy", "Jealousy", "", "jealousy: tight jaw, quick glances, a forced smile"),
  o("anger", "Anger", "", "anger: hard jaw, flared nose, controlled breath"),
  o("disgust", "Disgust", "", "disgust: upper lip raised, head pulled back"),
  o("fear", "Fear", "", "fear: wide eyes, shallow breath, body pulled back"),
  o("sadness", "Sadness", "", "sadness: wet eyes, lowered gaze, slow breath"),
  o("guilt", "Guilt", "", "guilt: eyes avoid the other person, shoulders drop"),
  o("surprise", "Surprise", "", "surprise: brows up, lips part, a short stop in movement"),
  o("trust", "Trust", "", "trust: open face, steady gaze, shoulders at rest"),
  o("hope", "Hope", "", "hope: eyes lift, the start of a smile"),
  o("joy", "Joy", "", "joy: a real smile that reaches the eyes"),
  o("cold", "Coldness", "", "coldness: empty face, slow movements, no reaction"),
];
export const LEVELS = ["", "barely showing it", "clearly", "with full force"] as const;

/** Colours run from the darkest to the lightest, and the last one is the accent. */
const pal = (id: string, name: string, say: string, ...colors: string[]): Palette & { say: string } => ({ id, name, say, colors });
export const PALETTES = [
  pal("blood-ash", "Blood and ash", "cold grey-blue shadows, pale skin, one deep red accent", "#07090c", "#1b2229", "#4a555e", "#b9b6ae", "#8e1118"),
  pal("candle", "Candle hall", "brown-black shadows, amber and honey highlights", "#0b0604", "#2f1709", "#7a4015", "#e8b060", "#ff8a2a"),
  pal("moonwater", "Moonlit water", "deep navy shadows, silver-blue highlights", "#040814", "#0f2140", "#2f5580", "#c4dcec", "#7fb8ff"),
  pal("night-city", "City after rain", "teal-black shadows, sodium orange and cyan lights", "#04090b", "#0d2a30", "#1f6a70", "#ffb765", "#ff6a1f"),
  pal("violet-club", "Velvet club", "violet and magenta light over black", "#08040f", "#2a1048", "#6a1f8a", "#f0b0d8", "#ff2f8e"),
  pal("dawn-ash", "First light", "lilac shadows, pale peach highlights, low contrast", "#1d1a28", "#4f4a66", "#9a8b9c", "#f6d9c4", "#ff9f7a"),
  pal("forest", "Black forest", "near-black green shadows, cold mist highlights", "#050a07", "#14281c", "#3f5f47", "#c8d6c8", "#8fb56a"),
  pal("bone", "Bone and iron", "almost no colour, warm whites, soft blacks", "#0e0e0e", "#343230", "#77726b", "#e9e2d4", "#b59a72"),
  pal("mono", "Black and white", "pure black and white, rich greys, no colour at all", "#050505", "#2b2b2b", "#777777", "#f2f2f2", "#c8c8c8"),
  pal("gold-power", "Old money", "dark green and walnut, polished gold highlights", "#080b08", "#1c2a1e", "#5b4a2a", "#ead9a8", "#d8a631"),
  pal("winter", "Winter road", "white-blue, thin light, dark coats", "#0c1218", "#37485a", "#8ba0b3", "#f1f6fa", "#c23b32"),
  pal("fever", "Fever", "sick yellow-green light, muddy shadows", "#0a0b04", "#2b2f10", "#74762a", "#dfe08a", "#c7ff3a"),
  pal("summer", "Lost summer", "faded film colours, warm sky, soft green", "#20180f", "#6b5134", "#9fae85", "#fbe7bd", "#f0764a"),
  pal("rose", "Rose silk", "dusty pink, wine shadows, cream skin", "#18080c", "#54202c", "#b06a72", "#fbe3da", "#e8476a"),
  pal("steel", "Glass tower", "blue-grey offices, clean whites, cold skin", "#070b10", "#1f3040", "#5c7890", "#e6eff5", "#2f8cff"),
  pal("natural", "Natural", "true-to-life colour, no colour cast", "#0f0f0f", "#4a4038", "#8c8a78", "#f3eee4", "#6f9bc8"),
];

const li = (angle: number, height: Light["height"], color: string, power: number, soft: number): Light => ({ angle, height, color, power, soft });
export const LIGHTINGS: (Lighting & { about: string; say: string })[] = [
  { id: "candle", name: "One candle", about: "Low, warm, alive", say: "lit by a single candle low in front of the person, warm flicker, everything else falls into black", lights: [li(25, "low", "#ff9a3d", 85, 35)] },
  { id: "window", name: "Window side", about: "Soft from one side", say: "soft daylight from one window at the side, the far half of the face in shadow", lights: [li(-80, "eye", "#d5e6ff", 90, 85)] },
  { id: "half", name: "Half face", about: "Two natures", say: "hard light from exactly one side: one half of the face bright, the other half black", lights: [li(90, "eye", "#ffe9d0", 100, 5)] },
  { id: "outline", name: "Outline", about: "Dark front, bright edge", say: "backlit: a bright edge around hair and shoulders, the face stays dark but readable", lights: [li(160, "high", "#cfe2ff", 100, 20), li(-150, "high", "#cfe2ff", 70, 20), li(0, "eye", "#5a6a86", 12, 90)] },
  { id: "shape", name: "Dark shape", about: "Only the outline", say: "full silhouette: the person is a black shape against a bright background, no light on the face", lights: [li(180, "eye", "#ffb45e", 100, 60)] },
  { id: "moon", name: "Moon through the room", about: "Cold, from high up", say: "cold moonlight falling from high at one side, blue shadows, thin haze in the beam", lights: [li(-60, "high", "#8fb4ff", 75, 25), li(150, "high", "#5c7fd0", 40, 30)] },
  { id: "above", name: "From the ceiling", about: "Eyes in shadow", say: "one lamp straight above, eye sockets in shadow, light pooling on the floor", lights: [li(0, "top", "#fff0d8", 95, 25)] },
  { id: "below", name: "From below", about: "Unnatural", say: "light from below the face, shadows going upward, unnatural and threatening", lights: [li(0, "low", "#ffb070", 90, 20)] },
  { id: "lamps", name: "Lamps in the room", about: "Light you can see", say: "lit only by lamps visible in the room, warm pools of light with darkness between them", lights: [li(60, "eye", "#ffb469", 70, 50), li(-130, "eye", "#ff9a4a", 55, 40)] },
  { id: "neon", name: "Two neons", about: "Pink against blue", say: "two coloured neon lights from opposite sides, magenta on one cheek and cyan on the other", lights: [li(-75, "eye", "#ff2f9e", 85, 40), li(80, "eye", "#19c8ff", 80, 40)] },
  { id: "fire", name: "Fireside", about: "Moving orange", say: "firelight from low at one side, moving orange light and dancing shadows", lights: [li(50, "low", "#ff7a22", 90, 45), li(-140, "eye", "#28406e", 30, 70)] },
  { id: "beauty", name: "Soft beauty", about: "Kind to faces", say: "large soft light from the front and slightly above, gentle shadows, bright eyes", lights: [li(15, "high", "#fff4ea", 80, 100), li(-60, "eye", "#ffe4d6", 30, 100)] },
  { id: "grey-day", name: "Grey day", about: "No clear source", say: "even overcast daylight without visible shadows", lights: [li(0, "top", "#dfe6ee", 55, 100), li(0, "eye", "#cfd6de", 45, 100)] },
  { id: "golden", name: "Last sun", about: "Low and gold", say: "low golden sun from behind at one side, warm edge light, long shadows", lights: [li(130, "eye", "#ffb04a", 100, 25), li(-20, "eye", "#8fa4c8", 28, 90)] },
];

const LISTS = { genre: GENRES, era: ERAS, tempo: TEMPOS, camera: CAMERAS, lens: LENSES, focal: FOCALS, aperture: APERTURES, frame: FRAMES, angle: ANGLES, move: MOVES, speed: SPEEDS, sound: SOUNDS } as const;
export type ListKey = keyof typeof LISTS;
export const optionsOf = (key: ListKey): readonly Option[] => LISTS[key];
export const LIST_KEYS = Object.keys(LISTS) as ListKey[];
export const pick = (key: ListKey, id: string | undefined) => (id ? optionsOf(key).find((x) => x.id === id) : undefined);

/** Later levels win: series, then scene, then shot. */
export function mergeDirection(...levels: (Direction | null | undefined)[]): Direction {
  const out: Direction = {};
  for (const level of levels) for (const [k, v] of Object.entries(level ?? {})) if (v !== undefined && v !== null) Object.assign(out, { [k]: v });
  return out;
}

const NAMES: [string, string][] = [["white", "#ffffff"], ["warm white", "#ffe9cc"], ["cream", "#f3e3c3"], ["amber", "#ffab45"], ["orange", "#ff7a22"], ["gold", "#d8a631"], ["yellow", "#ffe640"], ["yellow-green", "#b6e03a"], ["green", "#34b050"], ["dark green", "#1c3a26"], ["teal", "#1f7a80"], ["cyan", "#1fd0ff"], ["cool daylight blue", "#cfe2ff"], ["pale blue", "#8fb4ff"], ["blue", "#2a6dff"], ["navy", "#0f2140"], ["violet", "#7a35d8"], ["magenta", "#ff2f9e"], ["pink", "#f0a0b8"], ["red", "#e02a2a"], ["deep red", "#7a1016"], ["brown", "#6b4022"], ["dark brown", "#2f1709"], ["grey", "#808080"], ["blue-grey", "#5c7080"], ["dark grey", "#303030"], ["black", "#050505"]];
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** The closest everyday name, because models follow words better than codes. */
export function colorName(hex: string) {
  const a = rgb(hex);
  const far = (b: string) => rgb(b).reduce((n, v, i) => n + [2, 4, 3][i] * (v - a[i]) ** 2, 0);
  return NAMES.reduce((best, x) => (far(x[1]) < far(best[1]) ? x : best))[0];
}

export function lightWords(l: Light) {
  const a = ((l.angle % 360) + 540) % 360 - 180; // -180..180, 0 is the camera's side, positive is the right of the picture
  const side = a < 0 ? "left" : "right";
  const from = Math.abs(a) < 20 ? "from the camera side" : Math.abs(a) < 65 ? `from the front ${side}` : Math.abs(a) < 115 ? `from the ${side}` : Math.abs(a) < 160 ? `from behind on the ${side}` : "from directly behind";
  const height = { low: "below the face", eye: "at face height", high: "above the head", top: "straight overhead" }[l.height];
  return `${l.power > 70 ? "strong" : l.power > 35 ? "medium" : "faint"} ${l.soft > 60 ? "soft" : l.soft > 30 ? "slightly soft" : "hard"} ${colorName(l.color)} light ${l.height === "top" ? height : `${from}, ${height}`}`;
}
const lightingSay = (l: Lighting) => LIGHTINGS.find((x) => x.id === l.id)?.say ?? l.lights.map(lightWords).join("; ");
const paletteSay = (p: Palette) => {
  const known = PALETTES.find((x) => x.id === p.id)?.say;
  const names = [...new Set(p.colors.map(colorName))].join(", ");
  return known ?? `a grade built on ${names}`;
};

const DARK = new Set(["candle", "half", "outline", "shape", "moon", "above", "below", "lamps", "fire"]);

/** The choices as sentences for the video model. `has` says what the script itself already decides. */
export function directionLines(d: Direction, has: { camera?: boolean; light?: boolean; still?: boolean } = {}): string[] {
  const say = (k: ListKey) => pick(k, d[k])?.say;
  const film = [say("genre") && `Filmed as ${say("genre")}`, say("era")].filter(Boolean).join(", ");
  // a camera line in the script wins over the chosen framing and movement
  const shot = has.camera ? [] : [say("frame"), say("angle"), !has.still && say("move")];
  const camera = [...shot, say("camera"), say("lens"), say("focal"), say("aperture"), !has.still && say("speed")].filter(Boolean).join("; ");
  return [
    film && `${film}.`,
    camera && `Camera: ${camera}.`,
    d.palette && `Colour: ${paletteSay(d.palette)}.`,
    d.lighting && !has.light && `Light: ${lightingSay(d.lighting)}.${DARK.has(d.lighting.id) ? " Keep the dark areas dark, add no fill light." : ""}`,
  ].filter(Boolean) as string[];
}

/** Short names of everything that is not on Auto, for the screen. */
export function summary(d: Direction, keys: (ListKey | "palette" | "lighting")[]) {
  return keys.flatMap((k) => (k === "palette" || k === "lighting" ? d[k]?.name ?? [] : pick(k, d[k])?.name ?? []));
}
export const ALL_KEYS: (ListKey | "palette" | "lighting")[] = ["genre", "era", "tempo", "frame", "angle", "move", "speed", "camera", "lens", "focal", "aperture", "palette", "lighting", "sound"];
