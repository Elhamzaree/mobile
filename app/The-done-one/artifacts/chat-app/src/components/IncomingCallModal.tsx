import { useCall } from "@/contexts/CallContext";
import { UserAvatar } from "./UserAvatar";
import { Phone, PhoneOff, Video } from "lucide-react";

export function IncomingCallModal() {
  const { callState, acceptCall, rejectCall } = useCall();
  if (callState.status !== "incoming" || !callState.friendInfo) return null;
  const { friendInfo, type } = callState;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md">
      <div className="w-full max-w-sm mx-4 mb-8 sm:mb-0 bg-card border border-border rounded-3xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-8 duration-300">
        <div className="flex flex-col items-center gap-4 px-8 pt-10 pb-8">
          <div className="relative">
            <div className="w-24 h-24 rounded-full overflow-hidden">
              {friendInfo.avatarUrl ? (
                <img src={friendInfo.avatarUrl} alt={friendInfo.displayName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-primary flex items-center justify-center text-2xl font-bold text-primary-foreground">
                  {friendInfo.displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow">
              {type === "video" ? <Video className="w-4 h-4 text-white" /> : <Phone className="w-4 h-4 text-white" />}
            </span>
          </div>

          <div className="text-center space-y-1">
            <p className="text-xl font-bold text-foreground">{friendInfo.displayName}</p>
            <p className="text-sm text-muted-foreground">
              Incoming {type === "video" ? "video" : "voice"} call
            </p>
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-around px-10 pb-10">
          <button
            onClick={rejectCall}
            className="flex flex-col items-center gap-2.5 group"
            aria-label="Decline call"
          >
            <div className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center shadow-lg group-hover:bg-red-600 group-active:scale-95 transition-all duration-150">
              <PhoneOff className="w-7 h-7 text-white" />
            </div>
            <span className="text-xs text-muted-foreground font-medium">Decline</span>
          </button>

          <button
            onClick={acceptCall}
            className="flex flex-col items-center gap-2.5 group"
            aria-label="Accept call"
          >
            <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg group-hover:bg-emerald-600 group-active:scale-95 transition-all duration-150 animate-pulse">
              {type === "video" ? <Video className="w-7 h-7 text-white" /> : <Phone className="w-7 h-7 text-white" />}
            </div>
            <span className="text-xs text-muted-foreground font-medium">Accept</span>
          </button>
        </div>
      </div>
    </div>
  );
}
