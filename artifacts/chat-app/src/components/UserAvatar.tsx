import { useState } from "react";

interface UserAvatarProps {
  displayName: string;
  avatarUrl?: string | null;
  isOnline?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const AVATAR_COLORS = [
  "bg-violet-600",
  "bg-indigo-600",
  "bg-blue-600",
  "bg-cyan-600",
  "bg-emerald-600",
  "bg-rose-600",
  "bg-amber-600",
  "bg-pink-600",
];

function getColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) & 0xffff;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "?";
  return clean
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

const sizeMap = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-14 h-14 text-lg",
};

const dotMap = {
  sm: "w-2 h-2 border",
  md: "w-2.5 h-2.5 border-2",
  lg: "w-3.5 h-3.5 border-2",
};

export function UserAvatar({ displayName, avatarUrl, isOnline, size = "md", className = "" }: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const initials = getInitials(displayName);
  const color = getColor(displayName || "?");
  const sizeClass = sizeMap[size];
  const dotClass = dotMap[size];
  const showImg = avatarUrl && !imgError;

  return (
    <div className={`relative flex-shrink-0 ${className}`}>
      {showImg ? (
        <img
          src={avatarUrl}
          alt={displayName}
          className={`${sizeClass} rounded-full object-cover`}
          onError={() => setImgError(true)}
        />
      ) : (
        <div className={`${sizeClass} ${color} rounded-full flex items-center justify-center font-semibold text-white`}>
          {initials}
        </div>
      )}
      {isOnline !== undefined && (
        <span
          className={`absolute bottom-0 right-0 ${dotClass} rounded-full border-card ${isOnline ? "bg-emerald-500" : "bg-muted-foreground"}`}
        />
      )}
    </div>
  );
}
