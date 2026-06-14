import { useEffect, useRef, useState, useCallback } from "react";
import { useCall } from "@/contexts/CallContext";
import {
  Mic, MicOff, Video, VideoOff,
  Volume2, VolumeX, RotateCcw, PhoneOff, Minimize2,
} from "lucide-react";

function formatDuration(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ActiveCallScreen() {
  const {
    callState, localStream, remoteStream,
    isMuted, isCameraOff, isFrontCamera,
    endCall, toggleMute, toggleCamera, switchCamera,
  } = useCall();

  const [elapsed, setElapsed] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (callState.type === "video" && remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.volume = isSpeaker ? 1.0 : 0.15;
    }
    if (callState.type === "voice" && remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.volume = isSpeaker ? 1.0 : 0.15;
    }
  }, [remoteStream, callState.type, isSpeaker]);

  // Keep audio volume in sync when speaker toggle changes
  useEffect(() => {
    const vol = isSpeaker ? 1.0 : 0.15;
    if (remoteAudioRef.current) remoteAudioRef.current.volume = vol;
    if (remoteVideoRef.current) remoteVideoRef.current.volume = vol;
  }, [isSpeaker]);

  useEffect(() => {
    if (callState.status !== "active" || !callState.startedAt) return;
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - callState.startedAt!.getTime()) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [callState.status, callState.startedAt]);

  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    if (callState.type === "video") {
      controlsTimerRef.current = setTimeout(() => setShowControls(false), 4000);
    }
  }, [callState.type]);

  useEffect(() => {
    resetControlsTimer();
    return () => { if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current); };
  }, [resetControlsTimer]);

  if (callState.status === "idle") return null;

  const { friendInfo, type, status } = callState;
  if (!friendInfo) return null;

  const isVideo = type === "video";
  const isConnecting = status === "outgoing" || status === "incoming";

  if (isMinimized) {
    return (
      <div
        className="fixed bottom-24 right-4 z-[90] w-40 h-24 rounded-2xl overflow-hidden shadow-2xl border border-border cursor-pointer"
        onClick={() => setIsMinimized(false)}
      >
        <div className="w-full h-full bg-gray-900 flex items-center justify-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-sm font-bold text-white">
            {friendInfo.displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-white text-xs font-medium truncate max-w-[80px]">{friendInfo.displayName}</p>
            <p className="text-emerald-400 text-[10px]">{isConnecting ? "Calling..." : formatDuration(elapsed)}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col"
      onClick={isVideo ? resetControlsTimer : undefined}
    >
      {isVideo ? (
        <>
          <div className="absolute inset-0 bg-black">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
          </div>

          <div className="absolute top-4 right-4 w-32 h-48 rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl z-10">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
            {isCameraOff && (
              <div className="absolute inset-0 bg-gray-900 flex items-center justify-center">
                <VideoOff className="w-6 h-6 text-white/60" />
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900">
          <audio ref={remoteAudioRef} autoPlay playsInline />
        </div>
      )}

      <div
        className="relative z-10 flex flex-col h-full"
        style={{ transition: "opacity 0.3s" }}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between px-5 pt-12 pb-4"
          style={{ background: isVideo ? "linear-gradient(to bottom, rgba(0,0,0,0.7), transparent)" : "transparent" }}
        >
          <button
            onClick={() => setIsMinimized(true)}
            className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
          >
            <Minimize2 className="w-4 h-4 text-white" />
          </button>

          <div className="text-center">
            <p className="text-white font-semibold text-lg">{friendInfo.displayName}</p>
            <p className={`text-sm font-medium ${status === "active" ? "text-emerald-400" : "text-white/70 animate-pulse"}`}>
              {status === "outgoing" ? "Calling..." : status === "incoming" ? "Connecting..." : formatDuration(elapsed)}
            </p>
          </div>

          <div className="w-9" />
        </div>

        {/* Center — voice-only avatar */}
        {!isVideo && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="relative">
              <div className="w-32 h-32 rounded-full overflow-hidden ring-4 ring-white/20">
                {friendInfo.avatarUrl ? (
                  <img
                    src={friendInfo.avatarUrl}
                    alt={friendInfo.displayName}
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                ) : null}
                <div className="w-full h-full bg-primary flex items-center justify-center text-4xl font-bold text-primary-foreground">
                  {friendInfo.displayName.charAt(0).toUpperCase()}
                </div>
              </div>
              {status === "active" && (
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-gray-900" />
              )}
            </div>
          </div>
        )}

        {isVideo && <div className="flex-1" />}

        {/* Controls */}
        <div
          className="px-6 pb-12 pt-4 transition-opacity duration-300"
          style={{
            opacity: isVideo ? (showControls ? 1 : 0) : 1,
            background: isVideo ? "linear-gradient(to top, rgba(0,0,0,0.8), transparent)" : "transparent",
          }}
        >
          <div className="flex items-center justify-center gap-5 flex-wrap">
            {/* Mute */}
            <ControlBtn
              icon={isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
              label={isMuted ? "Unmute" : "Mute"}
              onClick={toggleMute}
              active={isMuted}
            />

            {/* Speaker toggle — always visible for both voice and video */}
            <ControlBtn
              icon={isSpeaker ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
              label={isSpeaker ? "Speaker" : "Earpiece"}
              onClick={() => setIsSpeaker(s => !s)}
              active={!isSpeaker}
            />

            {isVideo && (
              <>
                <ControlBtn
                  icon={isCameraOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
                  label={isCameraOff ? "Camera on" : "Camera off"}
                  onClick={toggleCamera}
                  active={isCameraOff}
                />
                <ControlBtn
                  icon={<RotateCcw className="w-6 h-6" />}
                  label="Flip"
                  onClick={switchCamera}
                />
              </>
            )}

            {/* End call */}
            <button
              onClick={endCall}
              className="flex flex-col items-center gap-2 group"
              aria-label="End call"
            >
              <div className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center shadow-lg group-hover:bg-red-600 group-active:scale-95 transition-all duration-150">
                <PhoneOff className="w-7 h-7 text-white" />
              </div>
              <span className="text-xs text-white/70 font-medium">End</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ControlBtn({
  icon, label, onClick, active = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-2 group" aria-label={label}>
      <div
        className={`w-14 h-14 rounded-full flex items-center justify-center shadow group-active:scale-95 transition-all duration-150 ${
          active ? "bg-white text-gray-900" : "bg-white/20 text-white hover:bg-white/30"
        }`}
      >
        {icon}
      </div>
      <span className="text-[11px] text-white/70 font-medium">{label}</span>
    </button>
  );
}
