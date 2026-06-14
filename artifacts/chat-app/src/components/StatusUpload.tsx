import { useState, useRef } from "react";
import { X, Image, Video, Type, Users, Globe, Loader2, AlertCircle } from "lucide-react";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
function getToken() { return localStorage.getItem("chatsphere_token") ?? ""; }

const BG_COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444",
  "#f97316", "#eab308", "#22c55e", "#06b6d4",
  "#1d4ed8", "#0f172a", "#7c3aed", "#be185d",
];

interface StatusUploadProps {
  onClose: () => void;
  onPosted: () => void;
}

export function StatusUpload({ onClose, onPosted }: StatusUploadProps) {
  const [tab, setTab] = useState<"text" | "image" | "video">("text");
  const [text, setText] = useState("");
  const [bgColor, setBgColor] = useState(BG_COLORS[0]);
  const [caption, setCaption] = useState("");
  const [privacy, setPrivacy] = useState<"friends" | "public">("friends");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (tab === "image" && !f.type.startsWith("image/")) { setError("Please select an image file."); return; }
    if (tab === "video" && !f.type.startsWith("video/")) { setError("Please select a video file."); return; }
    if (f.size > 50 * 1024 * 1024) { setError("File must be under 50 MB."); return; }
    setError("");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  async function uploadFile(f: File): Promise<string> {
    const token = getToken();
    return new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE}/storage/uploads/file`);
      xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
      xhr.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const { objectPath } = JSON.parse(xhr.responseText) as { objectPath: string };
            resolve(objectPath);
          } catch {
            reject(new Error("Invalid upload response"));
          }
        } else {
          reject(new Error("Upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("Upload network error"));
      xhr.send(f);
    });
  }

  async function handlePost() {
    setError("");
    if (tab === "text" && !text.trim()) { setError("Write something first."); return; }
    if ((tab === "image" || tab === "video") && !file) { setError("Select a file first."); return; }
    setUploading(true);
    try {
      const token = getToken();
      let body: Record<string, unknown> = { type: tab, privacy };
      if (tab === "text") {
        body.textContent = text.trim();
        body.bgColor = bgColor;
      } else {
        const objectPath = await uploadFile(file!);
        body.mediaUrl = objectPath;
        if (caption.trim()) body.caption = caption.trim();
      }
      const res = await fetch(`${API_BASE}/statuses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error ?? "Failed to post status");
      }
      onPosted();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-background rounded-t-2xl sm:rounded-2xl shadow-2xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-border flex-shrink-0">
          <h2 className="font-semibold text-foreground">New Status</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-accent flex items-center justify-center transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Type tabs */}
        <div className="flex border-b border-border flex-shrink-0">
          {(["text", "image", "video"] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setFile(null); setPreview(null); setError(""); }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium transition-colors ${tab === t ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}
            >
              {t === "text" && <Type className="w-3.5 h-3.5" />}
              {t === "image" && <Image className="w-3.5 h-3.5" />}
              {t === "video" && <Video className="w-3.5 h-3.5" />}
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Text status */}
          {tab === "text" && (
            <div className="p-4 space-y-4">
              <div
                className="rounded-xl flex items-center justify-center min-h-48 p-6 transition-colors"
                style={{ backgroundColor: bgColor }}
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type your status..."
                  maxLength={200}
                  className="bg-transparent text-white text-center text-xl font-semibold placeholder-white/60 resize-none w-full outline-none text-shadow"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.4)" }}
                  rows={3}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{text.length}/200</span>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-2">Background</p>
                <div className="flex gap-2 flex-wrap">
                  {BG_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setBgColor(c)}
                      className="w-8 h-8 rounded-full border-2 transition-all"
                      style={{
                        backgroundColor: c,
                        borderColor: bgColor === c ? "white" : "transparent",
                        transform: bgColor === c ? "scale(1.15)" : "scale(1)",
                        boxShadow: bgColor === c ? `0 0 0 2px ${c}` : "none",
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Image / Video */}
          {(tab === "image" || tab === "video") && (
            <div className="p-4 space-y-4">
              <input
                ref={fileRef}
                type="file"
                accept={tab === "image" ? "image/*" : "video/*"}
                className="hidden"
                onChange={handleFileChange}
              />
              {!preview ? (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="w-full min-h-48 rounded-xl border-2 border-dashed border-border hover:border-primary/50 hover:bg-accent/30 flex flex-col items-center justify-center gap-3 transition-all"
                >
                  {tab === "image" ? <Image className="w-10 h-10 text-muted-foreground/50" /> : <Video className="w-10 h-10 text-muted-foreground/50" />}
                  <span className="text-sm text-muted-foreground">Tap to select {tab === "image" ? "an image" : "a video"}</span>
                  <span className="text-xs text-muted-foreground/60">Max 50 MB{tab === "video" ? " · Keep under 30 seconds" : ""}</span>
                </button>
              ) : (
                <div className="relative rounded-xl overflow-hidden bg-black">
                  {tab === "image" ? (
                    <img src={preview} alt="preview" className="w-full max-h-64 object-contain" />
                  ) : (
                    <video src={preview} controls className="w-full max-h-64" />
                  )}
                  <button
                    onClick={() => { setFile(null); setPreview(null); }}
                    className="absolute top-2 right-2 w-7 h-7 bg-black/60 rounded-full flex items-center justify-center"
                  >
                    <X className="w-4 h-4 text-white" />
                  </button>
                </div>
              )}
              <div>
                <input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add a caption (optional)"
                  maxLength={150}
                  className="w-full bg-muted rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 ring-primary/40 transition-all"
                />
              </div>
            </div>
          )}

          {/* Privacy */}
          <div className="px-4 pb-4">
            <p className="text-xs font-medium text-muted-foreground mb-2">Visible to</p>
            <div className="flex gap-2">
              <button
                onClick={() => setPrivacy("friends")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-all ${privacy === "friends" ? "bg-primary/10 border-primary text-primary" : "border-border text-muted-foreground hover:bg-accent"}`}
              >
                <Users className="w-4 h-4" /> Friends
              </button>
              <button
                onClick={() => setPrivacy("public")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-all ${privacy === "public" ? "bg-primary/10 border-primary text-primary" : "border-border text-muted-foreground hover:bg-accent"}`}
              >
                <Globe className="w-4 h-4" /> Public
              </button>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="px-4 pb-2 flex items-center gap-2 text-sm text-red-500">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        {/* Post button */}
        <div className="px-4 pb-5 pt-2 flex-shrink-0">
          <button
            onClick={handlePost}
            disabled={uploading}
            className="w-full py-3 bg-gradient-to-r from-primary to-violet-500 text-white rounded-xl font-semibold text-sm hover:opacity-90 active:scale-95 transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {uploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</> : "Post Status"}
          </button>
        </div>
      </div>
    </div>
  );
}
