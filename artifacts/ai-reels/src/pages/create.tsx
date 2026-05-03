import { useState, useRef, useCallback, useEffect } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateReel,
  getListReelsQueryKey,
  getGetReelStatsQueryKey,
  getGetReelQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import {
  Sparkles, Loader2, Video, Download, ChevronDown, ChevronUp,
  Film, Mic, Clock, Languages, RotateCcw, ExternalLink,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPrompt } from "@/lib/utils";

/* ─── constants ─────────────────────────────────────────────────────────── */
const PLATFORMS = [
  { id: "youtube",  label: "YouTube",  Icon: SiYoutube,  color: "text-red-500",  ring: "ring-red-500/40" },
  { id: "tiktok",   label: "TikTok",   Icon: SiTiktok,   color: "text-cyan-400", ring: "ring-cyan-400/40" },
  { id: "facebook", label: "Facebook", Icon: SiFacebook, color: "text-blue-500", ring: "ring-blue-500/40" },
] as const;

const STYLES = [
  { id: "cinematic",    e: "🎬" }, { id: "cartoon",     e: "🎨" },
  { id: "documentary",  e: "📽" }, { id: "motivational", e: "⚡" },
  { id: "educational",  e: "📖" },
] as const;

const VOICES = [
  { id: "narrator",  label: "Narrator"  }, { id: "energetic", label: "Energetic" },
  { id: "calm",      label: "Calm"      }, { id: "dramatic",  label: "Dramatic"  },
  { id: "friendly",  label: "Friendly"  },
] as const;

const DURATIONS = [
  { value: 15, label: "15s" }, { value: 30, label: "30s" }, { value: 60, label: "60s" },
] as const;

const LANGUAGES = [
  { id: "english", label: "English",       flag: "🇺🇸" },
  { id: "urdu",    label: "Urdu / اردو",   flag: "🇵🇰" },
  { id: "hindi",   label: "Hindi / हिंदी",  flag: "🇮🇳" },
  { id: "arabic",  label: "Arabic / عربي",  flag: "🇸🇦" },
  { id: "spanish", label: "Spanish",        flag: "🇪🇸" },
  { id: "french",  label: "French",         flag: "🇫🇷" },
] as const;

/* ─── preset templates ───────────────────────────────────────────────────── */
const TEMPLATES = [
  {
    emoji: "🌅",
    label: "Morning Motivation",
    prompt: "A powerful motivational reel about starting your day with energy and purpose, showing a sunrise over mountains with uplifting visuals",
    style: "motivational" as const,
    platform: "tiktok" as const,
    duration: 30,
    gradient: "from-orange-500/20 to-yellow-500/10",
    border: "border-orange-500/20 hover:border-orange-500/50",
  },
  {
    emoji: "✈️",
    label: "Travel Highlight",
    prompt: "A stunning cinematic travel reel showcasing beautiful exotic destinations, turquoise waters, ancient temples and breathtaking landscapes",
    style: "cinematic" as const,
    platform: "youtube" as const,
    duration: 30,
    gradient: "from-blue-500/20 to-cyan-500/10",
    border: "border-blue-500/20 hover:border-blue-500/50",
  },
  {
    emoji: "💪",
    label: "Fitness & Gym",
    prompt: "A high-energy gym workout reel with intense training scenes, heavy lifting, cardio bursts and an athlete pushing their limits",
    style: "motivational" as const,
    platform: "tiktok" as const,
    duration: 15,
    gradient: "from-red-500/20 to-pink-500/10",
    border: "border-red-500/20 hover:border-red-500/50",
  },
  {
    emoji: "🍔",
    label: "Food Showcase",
    prompt: "A mouthwatering food reel featuring close-up shots of delicious meals being prepared and plated, with steam and vibrant colors",
    style: "cinematic" as const,
    platform: "facebook" as const,
    duration: 15,
    gradient: "from-amber-500/20 to-orange-500/10",
    border: "border-amber-500/20 hover:border-amber-500/50",
  },
  {
    emoji: "💡",
    label: "Did You Know",
    prompt: "An educational 'did you know' facts reel with surprising science facts about the universe, presented with engaging visuals and clear explanations",
    style: "educational" as const,
    platform: "youtube" as const,
    duration: 30,
    gradient: "from-purple-500/20 to-violet-500/10",
    border: "border-purple-500/20 hover:border-purple-500/50",
  },
  {
    emoji: "🛍️",
    label: "Product Showcase",
    prompt: "A sleek product showcase reel for a modern tech gadget, with dramatic lighting, 360-degree views and highlighting key features",
    style: "cinematic" as const,
    platform: "facebook" as const,
    duration: 30,
    gradient: "from-teal-500/20 to-green-500/10",
    border: "border-teal-500/20 hover:border-teal-500/50",
  },
  {
    emoji: "🌙",
    label: "Night City Vibes",
    prompt: "A cinematic night city reel with neon lights reflecting on wet streets, time-lapse traffic, glowing skyscrapers and a moody atmosphere",
    style: "cinematic" as const,
    platform: "tiktok" as const,
    duration: 30,
    gradient: "from-indigo-500/20 to-blue-500/10",
    border: "border-indigo-500/20 hover:border-indigo-500/50",
  },
  {
    emoji: "📚",
    label: "Study Tips",
    prompt: "A helpful study tips reel for students with practical advice on focus, memory techniques and productivity hacks for better exam results",
    style: "educational" as const,
    platform: "youtube" as const,
    duration: 60,
    gradient: "from-green-500/20 to-emerald-500/10",
    border: "border-green-500/20 hover:border-green-500/50",
  },
] as const;

/* ─── video export helpers ───────────────────────────────────────────────── */
async function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function buildVideo(
  frames: string[],
  duration: number,
  audioSrc: string | null | undefined,
  onProgress: (n: number) => void,
): Promise<Blob> {
  const W = 576, H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const frameDurationMs = (duration / frames.length) * 1000;
  const stream = canvas.captureStream(30);

  if (audioSrc) {
    try {
      const audioEl = new Audio(audioSrc);
      const aCtx = new AudioContext();
      const src = aCtx.createMediaElementSource(audioEl);
      const dest = aCtx.createMediaStreamDestination();
      src.connect(dest); src.connect(aCtx.destination);
      const track = dest.stream.getAudioTracks()[0];
      if (track) stream.addTrack(track);
      audioEl.play().catch(() => {});
    } catch { /* optional */ }
  }

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9" : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });

  rec.start(100);
  const imgs = await Promise.all(frames.map(loadImg));
  onProgress(10);

  for (let i = 0; i < frames.length; i++) {
    const t0 = performance.now(), t1 = t0 + frameDurationMs;
    while (performance.now() < t1) {
      const t = Math.min((performance.now() - t0) / frameDurationMs, 1);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(imgs[i], 0, 0, W, H);
      if (t > 0.8 && i < frames.length - 1) {
        ctx.globalAlpha = (t - 0.8) / 0.2;
        ctx.drawImage(imgs[i + 1], 0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    onProgress(10 + ((i + 1) / frames.length) * 80);
  }
  rec.stop();
  await done;
  onProgress(100);
  return new Blob(chunks, { type: mime });
}

/* ─── types ─────────────────────────────────────────────────────────────── */
type Phase = "idle" | "generating" | "building" | "done";
interface GenEvent { type: string; message?: string; scenes?: number; index?: number; total?: number; count?: number; }

/* ─── component ──────────────────────────────────────────────────────────── */
export default function Create() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createReel = useCreateReel();

  const [prompt, setPrompt] = useState("");
  const [platform, setPlatform] = useState<"youtube"|"tiktok"|"facebook">("tiktok");
  const [style, setStyle]     = useState<typeof STYLES[number]["id"]>("cinematic");
  const [voice, setVoice]     = useState<typeof VOICES[number]["id"]>("narrator");
  const [duration, setDuration] = useState(30);
  const [language, setLanguage] = useState<typeof LANGUAGES[number]["id"]>("english");
  const [showOpts, setShowOpts] = useState(false);

  const [phase, setPhase]       = useState<Phase>("idle");
  const [genProgress, setGenProgress] = useState(0);
  const [vidProgress, setVidProgress] = useState(0);
  const [events, setEvents]     = useState<GenEvent[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [reelId, setReelId]     = useState<number | null>(null);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);

  const textRef = useRef<HTMLTextAreaElement>(null);

  // auto-focus on mount
  useEffect(() => { textRef.current?.focus(); }, []);

  const buildPrompt = useCallback(() => {
    const lang = LANGUAGES.find(l => l.id === language);
    return language === "english"
      ? prompt.trim()
      : `[Generate all content in ${lang?.label ?? language}] ${prompt.trim()}`;
  }, [prompt, language]);

  const handleGenerate = async () => {
    if (!prompt.trim()) { textRef.current?.focus(); return; }
    setPhase("generating");
    setEvents([]);
    setGenProgress(5);
    setVideoUrl(null);
    setVideoBlob(null);
    setReelId(null);

    try {
      const reel = await createReel.mutateAsync({
        data: { prompt: buildPrompt(), platform, style, voiceStyle: voice, duration },
      });
      setReelId(reel.id);
      setGenProgress(10);

      const resp = await fetch(`/api/openai/reels/${reel.id}/generate-stream`, {
        method: "POST", headers: { "Content-Type": "application/json" },
      });
      if (!resp.body) throw new Error("No stream");

      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let frames: string[] = [];
      let audio: string | null = null;
      let dur = duration;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const ev: GenEvent & { reel?: { frames?: string[]; audioBase64?: string; duration?: number } } = JSON.parse(line.slice(6));
            setEvents((p) => [...p, ev]);
            if (ev.type === "status")      setGenProgress((p) => Math.min(p + 8, 30));
            if (ev.type === "script")      setGenProgress(40);
            if (ev.type === "frame")       setGenProgress(40 + ((ev.index ?? 0) + 1) / (ev.total ?? 4) * 38);
            if (ev.type === "frames_done") setGenProgress(82);
            if (ev.type === "audio_done")  setGenProgress(93);
            if (ev.type === "done") {
              setGenProgress(100);
              frames = (ev.reel?.frames as string[] | undefined) ?? [];
              audio  = (ev.reel?.audioBase64 as string | undefined) ?? null;
              dur    = (ev.reel?.duration as number | undefined) ?? duration;
              queryClient.invalidateQueries({ queryKey: getListReelsQueryKey() });
              queryClient.invalidateQueries({ queryKey: getGetReelStatsQueryKey() });
              queryClient.invalidateQueries({ queryKey: getGetReelQueryKey(reel.id) });
            }
          } catch { /* ignore */ }
        }
      }

      // If frames came from SSE done event, use them; otherwise fetch reel
      if (!frames.length) {
        const fetched = await fetch(`/api/reels/${reel.id}`);
        if (fetched.ok) {
          const data = await fetched.json();
          frames = data.frames ?? [];
          audio  = data.audioBase64 ?? null;
          dur    = data.duration ?? duration;
        }
      }

      if (!frames.length) {
        setPhase("done");
        toast({ title: "Reel saved", description: "No frames to render. View in library." });
        return;
      }

      // Auto-build video
      setPhase("building");
      setVidProgress(0);
      const blob = await buildVideo(frames, dur, audio, setVidProgress);
      const url = URL.createObjectURL(blob);
      setVideoBlob(blob);
      setVideoUrl(url);
      setPhase("done");

    } catch (err) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Something went wrong", variant: "destructive" });
      setPhase("idle");
    }
  };

  const handleDownload = () => {
    if (!videoBlob || !videoUrl) return;
    const a = document.createElement("a");
    a.href = videoUrl;
    a.download = `${cleanPrompt(prompt).slice(0, 40).replace(/\s+/g, "_")}.webm`;
    a.click();
  };

  const handleReset = () => {
    setPhase("idle");
    setVideoUrl(null);
    setVideoBlob(null);
    setEvents([]);
    setGenProgress(0);
    setVidProgress(0);
    setPrompt("");
    setTimeout(() => textRef.current?.focus(), 100);
  };

  const currentLang = LANGUAGES.find(l => l.id === language)!;
  const currentPlat = PLATFORMS.find(p => p.id === platform)!;

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-start pt-8 pb-16">
      <AnimatePresence mode="wait">

        {/* ── IDLE: ChatGPT-style input ── */}
        {phase === "idle" && (
          <motion.div key="idle" className="w-full max-w-2xl space-y-6"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>

            <div className="text-center space-y-2">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 mb-2">
                <Video className="w-7 h-7 text-primary" />
              </div>
              <h1 className="text-3xl font-bold tracking-tight">Create a Video</h1>
              <p className="text-muted-foreground">Describe your idea — AI will generate a short-form video reel</p>
            </div>

            {/* Main prompt box */}
            <div className="relative bg-card border border-border rounded-2xl shadow-lg overflow-hidden focus-within:border-primary/60 transition-colors">
              <Textarea
                ref={textRef}
                placeholder="Describe your video idea... e.g. A motivational reel about never giving up, with a sunrise scene and powerful music"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleGenerate(); }}
                className="min-h-32 resize-none border-0 bg-transparent text-base focus-visible:ring-0 p-4 pb-2"
              />
              {/* Bottom bar inside the box */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-border/50">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Quick options as small pills */}
                  {PLATFORMS.map((p) => {
                    const Icon = p.Icon;
                    return (
                      <button key={p.id} onClick={() => setPlatform(p.id)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                          platform === p.id
                            ? `bg-secondary border-primary/50 ${p.color}`
                            : "border-border bg-transparent text-muted-foreground hover:text-foreground"
                        }`}>
                        <Icon className="w-3 h-3" />{p.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground hidden sm:block">{currentLang.flag} {currentDur(duration)}</span>
                  <Button size="sm" variant="ghost" className="text-xs h-7 px-2 text-muted-foreground"
                    onClick={() => setShowOpts((v) => !v)}>
                    {showOpts ? <ChevronUp className="w-3 h-3 mr-1" /> : <ChevronDown className="w-3 h-3 mr-1" />}
                    Options
                  </Button>
                  <Button
                    size="sm"
                    className="px-4 font-semibold"
                    onClick={handleGenerate}
                    disabled={!prompt.trim() || createReel.isPending}
                  >
                    <Sparkles className="w-4 h-4 mr-1.5" />Generate
                  </Button>
                </div>
              </div>
            </div>

            {/* Collapsible options */}
            <AnimatePresence>
              {showOpts && (
                <motion.div key="opts" className="bg-card border border-border rounded-2xl p-4 space-y-4"
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>

                  {/* Style */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Film className="w-3 h-3" />Visual Style</p>
                    <div className="flex flex-wrap gap-2">
                      {STYLES.map((s) => (
                        <button key={s.id} onClick={() => setStyle(s.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-all ${
                            style === s.id ? "bg-primary/10 border-primary/50 text-primary" : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                          }`}>
                          {s.e} <span className="capitalize">{s.id}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Voice + Duration */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Mic className="w-3 h-3" />Voice</p>
                      <div className="flex flex-wrap gap-1.5">
                        {VOICES.map((v) => (
                          <button key={v.id} onClick={() => setVoice(v.id)}
                            className={`px-3 py-1 rounded-full text-xs border transition-all ${
                              voice === v.id ? "bg-primary/10 border-primary/50 text-primary" : "border-border bg-secondary text-muted-foreground"
                            }`}>{v.label}</button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Clock className="w-3 h-3" />Duration</p>
                      <div className="flex gap-2">
                        {DURATIONS.map((d) => (
                          <button key={d.value} onClick={() => setDuration(d.value)}
                            className={`flex-1 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                              duration === d.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary text-muted-foreground"
                            }`}>{d.label}</button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Language */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Languages className="w-3 h-3" />Language</p>
                    <div className="flex flex-wrap gap-2">
                      {LANGUAGES.map((l) => (
                        <button key={l.id} onClick={() => setLanguage(l.id)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-all ${
                            language === l.id ? "bg-primary/10 border-primary/50 text-primary" : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                          }`}>
                          {l.flag} {l.label.split(" / ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Template presets */}
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider text-center">
                Or generate instantly with a template
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TEMPLATES.map((t) => (
                  <div key={t.label}
                    className={`group relative flex flex-col items-start gap-1.5 p-3 rounded-xl border bg-gradient-to-br ${t.gradient} ${t.border} transition-all overflow-hidden cursor-pointer`}
                    onClick={() => {
                      setPrompt(t.prompt);
                      setStyle(t.style);
                      setPlatform(t.platform);
                      setDuration(t.duration);
                      textRef.current?.focus();
                    }}
                  >
                    <span className="text-2xl">{t.emoji}</span>
                    <span className="text-xs font-semibold text-foreground leading-tight">{t.label}</span>
                    <span className="text-[10px] text-muted-foreground capitalize">{t.style} · {t.duration}s</span>

                    {/* 1-tap generate overlay */}
                    <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl">
                      <button
                        className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white text-xs font-bold px-3 py-1.5 rounded-full transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrompt(t.prompt);
                          setStyle(t.style);
                          setPlatform(t.platform);
                          setDuration(t.duration);
                          setTimeout(() => handleGenerate(), 0);
                        }}
                      >
                        <Sparkles className="w-3 h-3" /> Generate Now
                      </button>
                      <span className="text-[10px] text-white/60">or click to edit</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-center text-xs text-muted-foreground">Press Ctrl+Enter to generate quickly</p>
          </motion.div>
        )}

        {/* ── GENERATING: live progress ── */}
        {(phase === "generating" || phase === "building") && (
          <motion.div key="gen" className="w-full max-w-md space-y-6 text-center"
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>

            <div className="space-y-3">
              <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 border border-primary/20">
                {phase === "generating"
                  ? <Sparkles className="w-9 h-9 text-primary animate-pulse" />
                  : <Video className="w-9 h-9 text-primary animate-pulse" />}
                <svg className="absolute inset-0 w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeWidth="3"
                    className="text-primary/20" />
                  <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeWidth="3"
                    strokeDasharray={`${2 * Math.PI * 36}`}
                    strokeDashoffset={`${2 * Math.PI * 36 * (1 - (phase === "generating" ? genProgress : vidProgress) / 100)}`}
                    className="text-primary transition-all duration-500" strokeLinecap="round" />
                </svg>
              </div>

              <div>
                <h2 className="text-xl font-bold">
                  {phase === "generating" ? "Generating your reel..." : "Building video..."}
                </h2>
                <p className="text-muted-foreground text-sm mt-1 max-w-xs mx-auto line-clamp-2">
                  "{cleanPrompt(prompt)}"
                </p>
              </div>

              <div className="space-y-1">
                <Progress value={phase === "generating" ? genProgress : vidProgress} className="h-2" />
                <p className="text-xs text-muted-foreground">
                  {phase === "generating"
                    ? Math.round(genProgress) + "% — writing script & creating visuals"
                    : Math.round(vidProgress) + "% — combining frames into video"}
                </p>
              </div>
            </div>

            {/* Live event log */}
            {phase === "generating" && events.length > 0 && (
              <div className="text-left bg-card border border-border rounded-xl p-3 space-y-1.5 max-h-40 overflow-y-auto">
                {events.slice(-6).map((e, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    {e.type === "done"
                      ? <span className="text-green-400">✓</span>
                      : i === Math.min(events.slice(-6).length - 1, 5)
                        ? <Loader2 className="w-3 h-3 text-primary animate-spin shrink-0" />
                        : <span className="text-muted-foreground">·</span>}
                    <span className={e.type === "done" ? "text-green-400" : "text-muted-foreground"}>
                      {eventLabel(e)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {/* ── DONE: video result ── */}
        {phase === "done" && (
          <motion.div key="done" className="w-full max-w-sm space-y-4"
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>

            <div className="text-center space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
                {currentLang.flag} {currentPlat.label} · {style} · {duration}s
              </p>
              <h2 className="text-xl font-bold line-clamp-2">{cleanPrompt(prompt)}</h2>
            </div>

            {/* Video player */}
            <div className="rounded-2xl overflow-hidden border border-border bg-black shadow-xl"
              style={{ aspectRatio: "9/16" }}>
              {videoUrl ? (
                <video src={videoUrl} controls autoPlay loop playsInline
                  className="w-full h-full object-cover" style={{ colorScheme: "dark" }} />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                  <Film className="w-10 h-10" />
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-2">
              {videoUrl && (
                <Button className="w-full font-semibold bg-green-600 hover:bg-green-700" onClick={handleDownload}>
                  <Download className="w-4 h-4 mr-2" />Download Video
                </Button>
              )}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={handleReset}>
                  <RotateCcw className="w-4 h-4 mr-2" />New Video
                </Button>
                {reelId && (
                  <Button variant="outline" className="flex-1" asChild>
                    <Link href={`/reel/${reelId}`}>
                      <ExternalLink className="w-4 h-4 mr-2" />View Details
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}

/* ─── helpers ────────────────────────────────────────────────────────────── */
function currentDur(d: number) { return `${d}s`; }
function eventLabel(e: GenEvent) {
  if (e.type === "status")      return e.message ?? "Processing...";
  if (e.type === "script")      return `Script ready — ${e.scenes ?? 0} scenes`;
  if (e.type === "frame")       return `Scene ${(e.index ?? 0) + 1} of ${e.total ?? 4}`;
  if (e.type === "frames_done") return `${e.count ?? 0} frames ready`;
  if (e.type === "audio_done")  return "Audio narration done";
  if (e.type === "done")        return "Generation complete!";
  return e.message ?? e.type;
}
