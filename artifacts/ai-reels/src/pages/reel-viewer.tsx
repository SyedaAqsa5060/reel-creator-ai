import { useState, useEffect, useRef } from "react";
import { useLocation, Link } from "wouter";
import { useGetReel, getGetReelQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import { Play, Pause, Volume2, VolumeX, Download, ArrowLeft, Clock, Film, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cleanPrompt } from "@/lib/utils";

const PLATFORM_CONFIG = {
  youtube: { label: "YouTube Shorts", Icon: SiYoutube, color: "text-red-500", aspect: "9/16" },
  tiktok: { label: "TikTok", Icon: SiTiktok, color: "text-cyan-400", aspect: "9/16" },
  facebook: { label: "Facebook Reels", Icon: SiFacebook, color: "text-blue-500", aspect: "9/16" },
};

interface ReelViewerProps {
  params: { id: string };
}

export default function ReelViewer({ params }: ReelViewerProps) {
  const id = parseInt(params.id, 10);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: reel, isLoading } = useGetReel(id, {
    query: {
      queryKey: getGetReelQueryKey(id),
      enabled: !!id,
      refetchInterval: (query) => {
        const status = (query.state.data as { status?: string } | undefined)?.status;
        return status === "generating" || status === "pending" ? 3000 : false;
      },
    },
  });

  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const frames = reel?.frames ?? [];
  const hasFrames = frames.length > 0;
  const hasAudio = !!reel?.audioBase64;

  // Setup audio
  useEffect(() => {
    if (reel?.audioBase64) {
      const audio = new Audio(reel.audioBase64);
      audio.loop = false;
      audioRef.current = audio;
      return () => {
        audio.pause();
        audioRef.current = null;
      };
    }
  }, [reel?.audioBase64]);

  // Slideshow timer
  useEffect(() => {
    if (isPlaying && hasFrames) {
      const frameDuration = ((reel?.duration ?? 30) / frames.length) * 1000;
      intervalRef.current = setInterval(() => {
        setCurrentFrame((prev) => {
          if (prev >= frames.length - 1) {
            setIsPlaying(false);
            audioRef.current?.pause();
            return prev;
          }
          return prev + 1;
        });
      }, frameDuration);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, hasFrames, frames.length, reel?.duration]);

  const handlePlay = () => {
    if (!hasFrames) return;
    if (isPlaying) {
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      if (currentFrame >= frames.length - 1) setCurrentFrame(0);
      setIsPlaying(true);
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.muted = isMuted;
        audioRef.current.play().catch(() => {});
      }
    }
  };

  const handleMute = () => {
    setIsMuted((m) => {
      if (audioRef.current) audioRef.current.muted = !m;
      return !m;
    });
  };

  const handleDownloadFrame = () => {
    if (!frames[currentFrame]) return;
    const a = document.createElement("a");
    a.href = frames[currentFrame];
    a.download = `reel-frame-${currentFrame + 1}.png`;
    a.click();
    toast({ title: "Frame downloaded" });
  };

  const platformCfg = PLATFORM_CONFIG[(reel?.platform ?? "tiktok") as keyof typeof PLATFORM_CONFIG] ?? PLATFORM_CONFIG.tiktok;
  const PlatformIcon = platformCfg.Icon;

  if (isLoading) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <Skeleton className="aspect-[9/16] rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!reel) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <h2 className="text-2xl font-bold mb-2">Reel not found</h2>
        <Button asChild variant="link"><Link href="/library">Back to Library</Link></Button>
      </div>
    );
  }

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
              <PlatformIcon className="w-4 h-4" />
              <span>{platformCfg.label}</span>
            </div>
            <span className="text-muted-foreground text-sm">•</span>
            <div className="flex items-center gap-1 text-muted-foreground text-sm capitalize">
              <Film className="w-3.5 h-3.5" />
              {reel.style}
            </div>
            <span className="text-muted-foreground text-sm">•</span>
            <div className="flex items-center gap-1 text-muted-foreground text-sm">
              <Clock className="w-3.5 h-3.5" />
              {reel.duration}s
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
        <div className="space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-black border border-border" style={{ aspectRatio: "9/16" }}>
            {reel.status === "generating" || reel.status === "pending" ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <span className="text-sm">Generating...</span>
              </div>
            ) : !hasFrames ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-muted-foreground">
                <Film className="w-10 h-10" />
                <span className="text-sm">No frames available</span>
              </div>
            ) : (
              <>
                <AnimatePresence mode="wait">
                  <motion.img
                    key={currentFrame}
                    src={frames[currentFrame]}
                    alt={`Frame ${currentFrame + 1}`}
                    className="w-full h-full object-cover"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4 }}
                  />
                </AnimatePresence>

                {/* Frame indicator */}
                <div className="absolute bottom-16 left-0 right-0 flex justify-center gap-1">
                  {frames.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => { setCurrentFrame(i); setIsPlaying(false); audioRef.current?.pause(); }}
                      className={`h-1 rounded-full transition-all ${i === currentFrame ? "bg-white w-6" : "bg-white/40 w-2"}`}
                    />
                  ))}
                </div>

                {/* Controls overlay */}
                <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center gap-2">
                  <button
                    onClick={() => setCurrentFrame((p) => Math.max(0, p - 1))}
                    className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4 text-white" />
                  </button>
                  <button
                    data-testid="button-play"
                    onClick={handlePlay}
                    className="w-9 h-9 rounded-full bg-primary hover:bg-primary/90 flex items-center justify-center transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4 text-white fill-white" /> : <Play className="w-4 h-4 text-white fill-white" />}
                  </button>
                  <button
                    onClick={() => setCurrentFrame((p) => Math.min(frames.length - 1, p + 1))}
                    className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4 text-white" />
                  </button>
                  <span className="text-white text-xs ml-1 font-mono">{currentFrame + 1}/{frames.length}</span>
                  {hasAudio && (
                    <button
                      onClick={handleMute}
                      className="ml-auto w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5 text-white" /> : <Volume2 className="w-3.5 h-3.5 text-white" />}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {reel.status === "completed" && hasFrames && (
            <Button variant="outline" className="w-full" onClick={handleDownloadFrame}>
              <Download className="w-4 h-4 mr-2" />
              Download Frame
            </Button>
          )}
        </div>

        {/* Details */}
        <div className="space-y-4">
          {/* Prompt */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Original Prompt</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-base leading-relaxed">{cleanPrompt(reel.prompt)}</p>
            </CardContent>
          </Card>

          {/* Script */}
          {reel.script && (
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Generated Script</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{cleanPrompt(reel.script ?? "")}</p>
              </CardContent>
            </Card>
          )}

          {/* Platform specs */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Platform Specs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Platform</span>
                  <div className={`flex items-center gap-1.5 font-medium ${platformCfg.color}`}>
                    <PlatformIcon className="w-3.5 h-3.5" />
                    {platformCfg.label}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Aspect Ratio</span>
                  <span className="font-mono">9:16</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Duration</span>
                  <span className="font-mono">{reel.duration}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Style</span>
                  <span className="capitalize">{reel.style}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Voice</span>
                  <span className="capitalize">{reel.voiceStyle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Frames</span>
                  <span>{frames.length}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Audio player */}
          {hasAudio && reel.audioBase64 && (
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Audio Narration</CardTitle>
              </CardHeader>
              <CardContent>
                <audio
                  data-testid="audio-player"
                  controls
                  src={reel.audioBase64}
                  className="w-full"
                  style={{ colorScheme: "dark" }}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}
