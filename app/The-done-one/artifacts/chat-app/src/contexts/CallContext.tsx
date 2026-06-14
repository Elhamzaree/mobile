import {
  createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode,
} from "react";
import { useSocket } from "./SocketContext";
import { useAuth } from "./AuthContext";
import { useToast } from "@/hooks/use-toast";

export type CallType = "voice" | "video";
export type CallStatus = "idle" | "outgoing" | "incoming" | "active";

export interface CallerInfo {
  userId: number;
  displayName: string;
  avatarUrl?: string | null;
}

export interface CallState {
  status: CallStatus;
  callId: string | null;
  type: CallType | null;
  friendInfo: CallerInfo | null;
  startedAt: Date | null;
}

interface CallContextType {
  callState: CallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  isFrontCamera: boolean;
  initiateCall: (friendId: number, friendInfo: CallerInfo, type: CallType) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
  {
    urls: "turn:openrelay.metered.ca:80",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
  {
    urls: "turn:openrelay.metered.ca:443",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
  {
    urls: "turn:openrelay.metered.ca:443?transport=tcp",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

const IDLE: CallState = { status: "idle", callId: null, type: null, friendInfo: null, startedAt: null };

const CallContext = createContext<CallContextType | undefined>(undefined);

export function CallProvider({ children }: { children: ReactNode }) {
  const { socket } = useSocket();
  const { user } = useAuth();
  const { toast } = useToast();

  const [callState, setCallState] = useState<CallState>(IDLE);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isFrontCamera, setIsFrontCamera] = useState(true);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescSet = useRef(false);
  const callStateRef = useRef<CallState>(IDLE);
  const incomingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const ringtoneRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => { callStateRef.current = callState; }, [callState]);

  // Request browser notification permission once on mount
  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  const startRingtone = useCallback((outgoing = false) => {
    try {
      const ctx = new AudioContext();
      let running = true;
      const play = () => {
        if (!running) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        if (outgoing) {
          osc.type = "sine";
          osc.frequency.setValueAtTime(440, ctx.currentTime);
          gain.gain.setValueAtTime(0.15, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
          osc.start(); osc.stop(ctx.currentTime + 0.4);
          if (running) setTimeout(play, 1800);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.2);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
          osc.start(); osc.stop(ctx.currentTime + 0.7);
          if (running) setTimeout(play, 1600);
        }
      };
      play();
      ringtoneRef.current = { stop: () => { running = false; ctx.close().catch(() => {}); } };
    } catch {}
  }, []);

  const stopRingtone = useCallback(() => {
    ringtoneRef.current?.stop();
    ringtoneRef.current = null;
  }, []);

  const getMedia = useCallback(async (type: CallType, facingMode: "user" | "environment" = "user") => {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: type === "video"
        ? { facingMode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
        : false,
    });
  }, []);

  const createPeer = useCallback((stream: MediaStream) => {
    const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 10 });
    stream.getTracks().forEach(t => peer.addTrack(t, stream));

    const remote = new MediaStream();
    setRemoteStream(remote);
    peer.ontrack = e => { e.streams[0]?.getTracks().forEach(t => remote.addTrack(t)); };

    peer.onicecandidate = e => {
      if (!e.candidate || !socket) return;
      const st = callStateRef.current;
      if (!st.callId || !st.friendInfo) return;
      socket.emit("call:ice", { to: st.friendInfo.userId, callId: st.callId, candidate: e.candidate.toJSON() });
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed") peer.restartIce();
    };

    peerRef.current = peer;
    return peer;
  }, [socket]);

  const applyPendingCandidates = useCallback(async () => {
    const peer = peerRef.current;
    if (!peer) return;
    for (const c of pendingCandidates.current) {
      try { await peer.addIceCandidate(new RTCIceCandidate(c)); } catch {}
    }
    pendingCandidates.current = [];
  }, []);

  const cleanup = useCallback(() => {
    stopRingtone();
    peerRef.current?.close();
    peerRef.current = null;
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setCallState(IDLE);
    pendingCandidates.current = [];
    remoteDescSet.current = false;
    incomingOfferRef.current = null;
  }, [stopRingtone]);

  const initiateCall = useCallback(async (friendId: number, friendInfo: CallerInfo, type: CallType) => {
    if (!socket || !user) return;
    if (callStateRef.current.status !== "idle") return;
    try {
      const stream = await getMedia(type);
      localStreamRef.current = stream;
      setLocalStream(stream);
      const callId = `${user.id}-${friendId}-${Date.now()}`;
      setCallState({ status: "outgoing", callId, type, friendInfo, startedAt: null });
      const peer = createPeer(stream);
      const offer = await peer.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: type === "video" });
      await peer.setLocalDescription(offer);
      socket.emit("call:initiate", {
        to: friendId, callId, type,
        offer: peer.localDescription,
        callerInfo: { userId: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
      });
      startRingtone(true);
    } catch {
      cleanup();
    }
  }, [socket, user, getMedia, createPeer, startRingtone, cleanup]);

  const acceptCall = useCallback(async () => {
    const state = callStateRef.current;
    if (!socket || state.status !== "incoming" || !state.callId) return;
    const offer = incomingOfferRef.current;
    if (!offer) return;
    try {
      stopRingtone();
      const stream = await getMedia(state.type!);
      localStreamRef.current = stream;
      setLocalStream(stream);
      const peer = createPeer(stream);
      await peer.setRemoteDescription(new RTCSessionDescription(offer));
      remoteDescSet.current = true;
      await applyPendingCandidates();
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      socket.emit("call:accept", { to: state.friendInfo!.userId, callId: state.callId, answer: peer.localDescription });
      setCallState(prev => ({ ...prev, status: "active", startedAt: new Date() }));
    } catch {
      cleanup();
    }
  }, [socket, getMedia, createPeer, stopRingtone, applyPendingCandidates, cleanup]);

  const rejectCall = useCallback(() => {
    const state = callStateRef.current;
    if (!socket || !state.callId || !state.friendInfo) return;
    socket.emit("call:reject", { to: state.friendInfo.userId, callId: state.callId });
    cleanup();
  }, [socket, cleanup]);

  const endCall = useCallback(() => {
    const state = callStateRef.current;
    if (!socket || !state.callId || !state.friendInfo) return;
    socket.emit("call:end", { to: state.friendInfo.userId, callId: state.callId });
    cleanup();
  }, [socket, cleanup]);

  const toggleMute = useCallback(() => {
    const audio = localStreamRef.current?.getAudioTracks()[0];
    if (!audio) return;
    audio.enabled = !audio.enabled;
    setIsMuted(!audio.enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const video = localStreamRef.current?.getVideoTracks()[0];
    if (!video) return;
    video.enabled = !video.enabled;
    setIsCameraOff(!video.enabled);
  }, []);

  const switchCamera = useCallback(async () => {
    const state = callStateRef.current;
    if (state.type !== "video") return;
    const newFacing = isFrontCamera ? "environment" : "user";
    setIsFrontCamera(f => !f);
    try {
      const newStream = await getMedia("video", newFacing);
      const newTrack = newStream.getVideoTracks()[0];
      const sender = peerRef.current?.getSenders().find(s => s.track?.kind === "video");
      if (sender && newTrack) await sender.replaceTrack(newTrack);
      localStreamRef.current?.getVideoTracks().forEach(t => t.stop());
      const audio = localStreamRef.current?.getAudioTracks()[0];
      const combined = new MediaStream();
      if (audio) combined.addTrack(audio);
      combined.addTrack(newTrack);
      localStreamRef.current = combined;
      setLocalStream(combined);
      newStream.getAudioTracks().forEach(t => t.stop());
    } catch {}
  }, [isFrontCamera, getMedia]);

  useEffect(() => {
    if (!socket) return;

    const onIncoming = (data: { callId: string; from: number; type: CallType; offer: RTCSessionDescriptionInit; callerInfo: CallerInfo }) => {
      if (callStateRef.current.status !== "idle") {
        socket.emit("call:busy", { to: data.from, callId: data.callId });
        return;
      }
      incomingOfferRef.current = data.offer;
      setCallState({ status: "incoming", callId: data.callId, type: data.type, friendInfo: data.callerInfo, startedAt: null });
      startRingtone(false);
    };

    const onAccepted = async (data: { callId: string; answer: RTCSessionDescriptionInit }) => {
      const peer = peerRef.current;
      if (!peer) return;
      stopRingtone();
      try {
        await peer.setRemoteDescription(new RTCSessionDescription(data.answer));
        remoteDescSet.current = true;
        await applyPendingCandidates();
        setCallState(prev => ({ ...prev, status: "active", startedAt: new Date() }));
      } catch {}
    };

    const onRejected = () => {
      const state = callStateRef.current;
      cleanup();
      if (state.friendInfo && state.type) {
        toast({
          title: "📵 Call declined",
          description: `${state.friendInfo.displayName} declined your ${state.type} call`,
          duration: 6000,
        });
      }
    };

    const onEnded = () => {
      const state = callStateRef.current;
      const wasMissed = state.status === "incoming";
      const friendInfo = state.friendInfo;
      const callType = state.type;
      cleanup();
      if (wasMissed && friendInfo && callType) {
        toast({
          title: "📞 Missed call",
          description: `You missed a ${callType} call from ${friendInfo.displayName}`,
          variant: "destructive",
          duration: 10000,
        });
        // Native OS notification when tab is not focused
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && document.hidden) {
          try {
            new Notification(`Missed ${callType} call`, {
              body: `You missed a call from ${friendInfo.displayName}`,
              icon: "/favicon.ico",
              tag: "missed-call",
              requireInteraction: true,
            });
          } catch {}
        }
      }
    };

    const onBusy = () => {
      const state = callStateRef.current;
      cleanup();
      if (state.friendInfo) {
        toast({
          title: "🔴 User is busy",
          description: `${state.friendInfo.displayName} is currently in another call`,
          duration: 6000,
        });
      }
    };

    const onIce = async (data: { callId: string; candidate: RTCIceCandidateInit }) => {
      const peer = peerRef.current;
      if (!peer) return;
      if (remoteDescSet.current) {
        try { await peer.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch {}
      } else {
        pendingCandidates.current.push(data.candidate);
      }
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:rejected", onRejected);
    socket.on("call:ended", onEnded);
    socket.on("call:busy", onBusy);
    socket.on("call:ice", onIce);

    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:rejected", onRejected);
      socket.off("call:ended", onEnded);
      socket.off("call:busy", onBusy);
      socket.off("call:ice", onIce);
    };
  }, [socket, startRingtone, stopRingtone, applyPendingCandidates, cleanup, toast]);

  return (
    <CallContext.Provider value={{
      callState, localStream, remoteStream,
      isMuted, isCameraOff, isSpeakerOn, isFrontCamera,
      initiateCall, acceptCall, rejectCall, endCall,
      toggleMute, toggleCamera, switchCamera,
    }}>
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within CallProvider");
  return ctx;
}
