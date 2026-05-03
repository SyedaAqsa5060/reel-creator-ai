import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { useGetReel, getGetReelQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import {
  Play, Pause, Volume2, VolumeX, Download, ArrowLeft, Clock,
  Film, ChevronLeft, ChevronRight, Loader2, Video, CheckCircle2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPrompt } from "@/lib/utils";

const PLATFORM_CONFIG = {
  youtube:  { label: "YouTube Shorts", Icon: SiYoutube,  color: "text-red-500" },
  tiktok:   { label: "TikTok",         Icon: SiTiktok,   color: "text-cyan-400" },
  facebook: { label: "Facebook Reels", Icon: SiFacebook, color: "text-blue-500" },
};

interface ReelViewerProps { params: { id: string } }

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function exportVideo(
  frames: string[],
  duration: number,
  audioSrc: string | null | undefined,
  onProgress: (p: number) => void
): Promise<Blob> {
  const W = 576, H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  const frameDurationMs = (duration / frames.length) * 1000;
  const fps = 30;
  const stream = canvas.captureStream(fps);

  let audioTrack: MediaStreamTrack | null = null;
  let audioEl: HTMLAudioElement | null = null;
  if (audioSrc) {
    try {
      audioEl = new Audio(audioSrc);
      const audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(audioEl);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      src.connect(audioCtx.destination);
      audioTrack = dest.stream.getAudioTracks()[0];
      if (audioTrack) stream.addTrack(audioTrack);
    } catch { /* audio optional */ }
  }

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const recordingDone = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });

  recorder.start(100);
  audioEl?.play().catch(() => {});

  const imgs = await Promise.all(frames.map(loadImage));
  onProgress(10);

  for (let i = 0; i < frames.length; i++) {
    const startTime = performance.now();
    const endTime = startTime + frameDurationMs;

    while (performance.now() < endTime) {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / frameDurationMs, 1);

      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(imgs[i], 0, 0, W, H);

      // Subtle Ken Burns zoom
      const scale = 1 + t * 0.04;
      const ox = (W - W * scale) / 2;
      const oy = (H - H * scale) / 2;
      ctx.save();
      ctx.globalAlpha = 0;
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.restore();

      // Draw cross-fade to next frame
      if (t > 0.8 && i < frames.length - 1) {
        const alpha = (t - 0.8) / 0.2;
        ctx.globalAlpha = alpha;
        ctx.drawImage(imgs[i + 1], 0, 0, W, H);
        ctx.globalAlpha = 1;
      }

      await new Promise((r) => requestAnimationFrame(r));
    }

    onProgress(10 + ((i + 1) / frames.length) * 80);
  }

  recorder.stop();
  audioEl?.pause();
  await recordingDone;

  onProgress(100);
  return new Blob(chunks, { type: mimeType });
}

export default function ReelViewer({ params }: ReelViewerProps) {
  const id = parseInt(params.id, 10);
  const { toast } = useToast();

  const { data: reel, isLoading } = useGetReel(id, {
    query: {
      queryKey: getGetReelQueryKey(id),
      enabled: !!id,
      refetchInterval: (query) => {
        const s = (query.state.data as { status?: string } | undefined)?.status;
        return s === "generating" || s === "pending" ? 3000 : false;
      },
    },
  });

  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportDone, setExportDone] = useState(false);
  const [videoBlobUrl, setVideoBlobUrl] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const frames = reel?.frames ?? [];
  const hasFrames = frames.length > 0;
  const hasAudio = !!reel?.audioBase64;

  useEffect(() => {
    if (reel?.audioBase64) {
      const audio = new Audio(reel.audioBase64);
      audioRef.current = audio;
      return () => { audio.pause(); audioRef.current = null; };
    }
  }, [reel?.audioBase64]);

  useEffect(() => {
    if (isPlaying && hasFrames) {
      const frameDuration = ((reel?.duration ?? 30) / frames.length) * 1000;
      intervalRef.current = setInterval(() => {
        setCurrentFrame((prev) => {
          if (prev >= frames.length - 1) { setIsPlaying(false); audioRef.current?.pause(); return prev; }
          return prev + 1;
        });
      }, frameDuration);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPlaying, hasFrames, frames.length, reel?.duration]);

  const handlePlay = () => {
    if (!hasFrames) return;
    if (isPlaying) { setIsPlaying(false); audioRef.current?.pause(); }
    else {
      if (currentFrame >= frames.length - 1) setCurrentFrame(0);
      setIsPlaying(true);
      if (audioRef.current) { audioRef.current.currentTime = 0; audioRef.current.muted = isMuted; audioRef.current.play().catch(() => {}); }
    }
  };

  const handleMute = () => {
    setIsMuted((m) => { if (audioRef.current) audioRef.current.muted = !m; return !m; });
  };

  const handleExportVideo = useCallback(async () => {
    if (!hasFrames || exporting) return;
    if (videoBlobUrl) {
      const a = document.createElement("a");
      a.href = videoBlobUrl;
      a.download = `${cleanPrompt(reel?.title ?? reel?.prompt ?? "reel").slice(0, 40).replace(/\s+/g, "_")}.webm`;
      a.click();
      return;
    }
    setExporting(true);
    setExportProgress(0);
    setExportDone(false);
    try {
      const blob = await exportVideo(frames, reel?.duration ?? 30, reel?.audioBase64, setExportProgress);
      const url = URL.createObjectURL(blob);
      setVideoBlobUrl(url);
      setExportDone(true);
      toast({ title: "Video ready!", description: "Click the button again to download." });
    } catch (err) {
      toast({ title: "Export failed", description: err instanceof Error ? err.message : "Could not create video", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  }, [hasFrames, exporting, videoBlobUrl, frames, reel, toast]);

  const platformCfg = PLATFORM_CONFIG[(reel?.platform ?? "tiktok") as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.tiktok;
  const PlatformIcon = platformCfg.Icon;

  if (isLoading) return (
    <div className="space-y-8">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Skeleton className="aspect-[9/16] rounded-2xl" />
        <div className="space-y-4"><Skeleton className="h-6 w-48" /><Skeleton className="h-32 w-full" /></div>
      </div>
    </div>
  );

  if (!reel) return (
    <div className="flex flex-col items-center justify-center py-24">
      <h2 className="text-2xl font-bold mb-2">Reel not found</h2>
      <Button asChild variant="link"><Link href="/library">Back to Library</Link></Button>
    </div>
  );

  return (
    <motion.div className="space-y-6" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/library"><ArrowLeft className="w-5 h-5" /></Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold truncate">{cleanPrompt(reel.title ?? reel.prompt)}</h1>
          <div className="flex items-center gap-3 mt-1">
            <div className={`flex items-center gap-1.5 text-sm ${platformCfg.color}`}>
              <PlatformIcon className="w-4 h-4" /><span>{platformCfg.label}</span>
            </div>
            <span className="text-muted-foreground text-sm">•</span>
            <div className="flex items-center gap-1 text-muted-foreground text-sm capitalize">
              <Film className="w-3.5 h-3.5" />{reel.style}
            </div>
            <span className="text-muted-foreground text-sm">•</span>
            <div className="flex items-center gap-1 text-muted-foreground text-sm">
              <Clock className="w-3.5 h-3.5" />{reel.duration}s
            </div>
          </div>
        </div>
        <Badge className={
          reel.status === "completed" ? "bg-green-500/15 text-green-400 border border-green-500/30" :
          reel.status === "generating" ? "bg-yellow-500/15 text-yellow-400 border border-yellow-500/30 animate-pulse" :
          reel.status === "failed" ? "bg-red-500/15 text-red-400 border border-red-500/30" :
          "bg-secondary text-muted-foreground border border-border"
        }>
          {reel.status === "generating" && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
          {reel.status}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-8">
        {/* Video Preview */}
        <div className="space-y-3">
          <div className="relative rounded-2xl overflow-hidden bg-black border border-border" style={{ aspectRatio: "9/16" }}>
            {reel.status === "generating" || reel.status === "pending" ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <span className="text-sm">Generating...</span>
              </div>
            ) : exporting ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-muted-foreground px-6">
                <div className="relative">
                  <Video className="w-12 h-12 text-primary/40" />
                  <Loader2 className="w-6 h-6 animate-spin text-primary absolute -bottom-1 -right-1" />
                </div>
                <div className="text-center space-y-2 w-full">
                  <p className="text-sm font-medium text-foreground">Creating video...</p>
                  <Progress value={exportProgress} className="h-2" />
                  <p className="text-xs text-muted-foreground">{Math.round(exportProgress)}%</p>
                </div>
              </div>
            ) : videoBlobUrl ? (
              <video
                src={videoBlobUrl}
                controls
                autoPlay
                loop
                playsInline
                className="w-full h-full object-cover"
                style={{ colorScheme: "dark" }}
              />
            ) : !hasFrames ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <Film className="w-10 h-10" /><span className="text-sm">No frames available</span>
              </div>
            ) : (
              <>
                <AnimatePresence mode="wait">
                  <motion.img key={currentFrame} src={frames[currentFrame]} alt={`Frame ${currentFrame + 1}`}
                    className="w-full h-full object-cover"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
                  />
                </AnimatePresence>
                <div className="absolute bottom-16 left-0 right-0 flex justify-center gap-1">
                  {frames.map((_, i) => (
                    <button key={i} onClick={() => { setCurrentFrame(i); setIsPlaying(false); audioRef.current?.pause(); }}
                      className={`h-1 rounded-full transition-all ${i === currentFrame ? "bg-white w-6" : "bg-white/40 w-2"}`} />
                  ))}
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center gap-2">
                  <button onClick={() => setCurrentFrame((p) => Math.max(0, p - 1))}
                    className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
                    <ChevronLeft className="w-4 h-4 text-white" />
                  </button>
                  <button onClick={handlePlay}
                    className="w-9 h-9 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-colors">
                    {isPlaying ? <Pause className="w-4 h-4 text-white fill-white" /> : <Play className="w-4 h-4 text-white fill-white" />}
                  </button>
                  <button onClick={() => setCurrentFrame((p) => Math.min(frames.length - 1, p + 1))}
                    className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
                    <ChevronRight className="w-4 h-4 text-white" />
                  </button>
                  <span className="text-white text-xs ml-1 font-mono">{currentFrame + 1}/{frames.length}</span>
                  {hasAudio && (
                    <button onClick={handleMute}
                      className="ml-auto w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
                      {isMuted ? <VolumeX className="w-3.5 h-3.5 text-white" /> : <Volume2 className="w-3.5 h-3.5 text-white" />}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Action Buttons */}
          {reel.status === "completed" && hasFrames && (
            <div className="space-y-2">
              {!videoBlobUrl && (
                <Button className="w-full font-semibold" onClick={handleExportVideo} disabled={exporting}>
                  {exporting
                    ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating Video...</>
                    : <><Video className="w-4 h-4 mr-2" />Generate Video</>}
                </Button>
              )}
              {videoBlobUrl && (
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setVideoBlobUrl(null)}>
                    <Film className="w-4 h-4 mr-2" />Frames
                  </Button>
                  <Button className="flex-1 bg-green-600 hover:bg-green-700 font-semibold" onClick={handleExportVideo}>
                    <Download className="w-4 h-4 mr-2" />Download
                  </Button>
                </div>
              )}
              {!videoBlobUrl && !exporting && (
                <p className="text-xs text-muted-foreground text-center">Combines frames into a playable video</p>
              )}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="space-y-4">
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Original Prompt</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-base leading-relaxed">{cleanPrompt(reel.prompt)}</p>
            </CardContent>
          </Card>

          {reel.script && (
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Generated Script</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{cleanPrompt(reel.script)}</p>
              </CardContent>
            </Card>
          )}

          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Platform Specs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                {[
                  ["Platform", <span className={`flex items-center gap-1.5 font-medium ${platformCfg.color}`}><PlatformIcon className="w-3.5 h-3.5" />{platformCfg.label}</span>],
                  ["Aspect Ratio", <span className="font-mono">9:16</span>],
                  ["Duration", <span className="font-mono">{reel.duration}s</span>],
                  ["Style", <span className="capitalize">{reel.style}</span>],
                  ["Voice", <span className="capitalize">{reel.voiceStyle}</span>],
                  ["Frames", <span>{frames.length}</span>],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between items-center">
                    <span className="text-muted-foreground">{label}</span>
                    {value}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {hasAudio && reel.audioBase64 && (
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Audio Narration</CardTitle>
              </CardHeader>
              <CardContent>
                <audio controls src={reel.audioBase64} className="w-full" style={{ colorScheme: "dark" }} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}
