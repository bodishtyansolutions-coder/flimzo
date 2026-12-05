export const AVATARS: Record<string, string> = {
  blue: "linear-gradient(135deg,#0057ff,#6b9bff)",
  violet: "linear-gradient(135deg,#5b3cf5,#b18cff)",
  green: "linear-gradient(135deg,#0f9d58,#7be0a8)",
  amber: "linear-gradient(135deg,#f59e0b,#fde68a)",
  rose: "linear-gradient(135deg,#e11d48,#fda4af)",
  cyan: "linear-gradient(135deg,#0891b2,#67e8f9)",
  white: "linear-gradient(135deg,#d4d4d8,#ffffff)",
};
export const avatarBg = (k?: string | null) => AVATARS[k ?? "blue"] ?? AVATARS.blue;
