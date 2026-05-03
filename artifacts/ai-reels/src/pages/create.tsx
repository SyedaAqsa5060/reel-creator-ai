import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateReel,
  getListReelsQueryKey,
  getGetReelStatsQueryKey,
  getGetReelQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import { Film, Mic, Clock, Sparkles, CheckCircle, AlertCircle, Loader2, Languages } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const PLATFORMS = [
  { id: "youtube", label: "YouTube Shorts", icon: SiYoutube, color: "text-red-500", active: "bg-red-500/10 border-red-500/40" },
  { id: "tiktok",  label: "TikTok",         icon: SiTiktok,  color: "text-cyan-400", active: "bg-cyan-400/10 border-cyan-400/40" },
  { id: "facebook",label: "Facebook Reels", icon: SiFacebook, color: "text-blue-500", active: "bg-blue-500/10 border-blue-500/40" },
] as const;

const STYLES = [
  { id: "cinematic",    label: "Cinematic",    icon: "🎬" },
  { id: "cartoon",      label: "Cartoon",      icon: "🎨" },
  { id: "documentary",  label: "Documentary",  icon: "📽" },
  { id: "motivational", label: "Motivational", icon: "⚡" },
  { id: "educational",  label: "Educational",  icon: "📖" },
] as const;

const VOICES = [
  { id: "narrator",  label: "Narrator",  desc: "Deep & authoritative" },
  { id: "energetic", label: "Energetic", desc: "High energy & hype" },
  { id: "calm",      label: "Calm",      desc: "Soothing & measured" },
  { id: "dramatic",  label: "Dramatic",  desc: "Intense & theatrical" },
  { id: "friendly",  label: "Friendly",  desc: "Warm & conversational" },
] as const;

const DURATIONS = [
  { value: 15, label: "15s", desc: "Quick" },
  { value: 30, label: "30s", desc: "Standard" },
  { value: 60, label: "60s", desc: "Deep dive" },
] as const;

const LANGUAGES = [
  { id: "english", label: "English",      flag: "🇺🇸" },
  { id: "urdu",    label: "Urdu / اردو",  flag: "🇵🇰" },
  { id: "hindi",   label: "Hindi / हिंदी", flag: "🇮🇳" },
  { id: "arabic",  label: "Arabic / عربي", flag: "🇸🇦" },
  { id: "spanish", label: "Spanish",      flag: "🇪🇸" },
  { id: "french",  label: "French",       flag: "🇫🇷" },
] as const;

interface GenerationEvent {
  type: string;
  message?: string;
  title?: string;
  scenes?: number;
  index?: number;
  total?: number;
  count?: number;
  reel?: Record<string, unknown>;
}

export default function Create() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [prompt, setPrompt] = useState("");
  const [platform, setPlatform] = useState<"youtube" | "tiktok" | "facebook">("tiktok");
  const [style, setStyle] = useState<"cinematic" | "cartoon" | "documentary" | "motivational" | "educational">("cinematic");
  const [voiceStyle, setVoiceStyle] = useState<"narrator" | "energetic" | "calm" | "dramatic" | "friendly">("narrator");
  const [duration, setDuration] = useState(30);
  const [language, setLanguage] = useState<typeof LANGUAGES[number]["id"]>("english");

  const [generating, setGenerating] = useState(false);
  const [events, setEvents] = useState<GenerationEvent[]>([]);
  const [progress, setProgress] = useState(0);

  const createReel = useCreateReel();

  const buildFullPrompt = () => {
    const lang = LANGUAGES.find(l => l.id === language);
    if (language === "english") return prompt.trim();
    return `[Generate all content in ${lang?.label ?? language}] ${prompt.trim()}`;
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast({ title: "Enter a prompt", description: "Describe what your reel should be about.", variant: "destructive" });
      return;
    }

    setGenerating(true);
    setEvents([]);
    setProgress(5);

    try {
      const reel = await createReel.mutateAsync({
        data: { prompt: buildFullPrompt(), platform, style, voiceStyle, duration },
      });
      setProgress(10);

      const response = await fetch(`/api/openai/reels/${reel.id}/generate-stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.body) throw new Error("No stream received");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event: GenerationEvent = JSON.parse(line.slice(6));
            setEvents((prev) => [...prev, event]);
            if (event.type === "status")      setProgress((p) => Math.min(p + 8, 30));
            if (event.type === "script")      setProgress(40);
            if (event.type === "frame")       setProgress(40 + ((event.index ?? 0) + 1) / (event.total ?? 4) * 38);
            if (event.type === "frames_done") setProgress(82);
            if (event.type === "audio_done")  setProgress(93);
            if (event.type === "done") {
              setProgress(100);
              queryClient.invalidateQueries({ queryKey: getListReelsQueryKey() });
              queryClient.invalidateQueries({ queryKey: getGetReelStatsQueryKey() });
              queryClient.invalidateQueries({ queryKey: getGetReelQueryKey(reel.id) });
              setTimeout(() => navigate(`/reel/${reel.id}`), 700);
            }
            if (event.type === "error") {
              toast({ title: "Generation failed", description: event.message, variant: "destructive" });
            }
          } catch { /* ignore parse errors */ }
        }
      }
    } catch (err) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Something went wrong", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const getEventIcon = (e: GenerationEvent, isLast: boolean) => {
    if (e.type === "error") return <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />;
    if (e.type === "done")  return <CheckCircle className="w-4 h-4 text-green-500 shrink-0" />;
    if (isLast && generating) return <Loader2 className="w-4 h-4 text-primary shrink-0 animate-spin" />;
    return <CheckCircle className="w-4 h-4 text-green-500/60 shrink-0" />;
  };

  const getEventLabel = (e: GenerationEvent) => {
    if (e.type === "status")      return e.message ?? "Processing...";
    if (e.type === "script")      return `Script ready — ${e.scenes ?? 0} scenes`;
    if (e.type === "frame")       return `Generating scene ${(e.index ?? 0) + 1} of ${e.total ?? 4}...`;
    if (e.type === "frames_done") return `${e.count ?? 0} frames generated`;
    if (e.type === "audio_done")  return "Audio narration ready";
    if (e.type === "done")        return "Reel complete! Redirecting...";
    if (e.type === "error")       return e.message ?? "Error";
    return e.type;
  };

  return (
    <motion.div className="space-y-6 max-w-3xl" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <div>
        <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">Create Reel</h1>
        <p className="text-muted-foreground mt-1 text-lg">Describe your idea and let AI bring it to life.</p>
      </div>

      {!generating ? (
        <div className="space-y-4">
          {/* Prompt */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><Sparkles className="w-4 h-4 text-primary" /> Your Idea</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="e.g. A breathtaking time-lapse of a city coming alive at night, with golden lights reflecting on rain-soaked streets..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="min-h-24 resize-none bg-secondary border-border text-base"
              />
              <p className="text-xs text-muted-foreground mt-1.5">{prompt.length} chars — be specific for better results</p>
            </CardContent>
          </Card>

          {/* Language */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><Languages className="w-4 h-4 text-primary" /> Content Language</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    onClick={() => setLanguage(lang.id)}
                    className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border-2 transition-all text-center ${
                      language === lang.id
                        ? "border-primary bg-primary/10"
                        : "border-border bg-secondary hover:bg-secondary/70"
                    }`}
                  >
                    <span className="text-xl">{lang.flag}</span>
                    <span className={`text-xs font-medium leading-tight ${language === lang.id ? "text-primary" : "text-muted-foreground"}`}>
                      {lang.label.split(" / ")[0]}
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Platform */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Platform</CardTitle>
              <CardDescription className="text-xs">Where will this reel be published?</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                {PLATFORMS.map((p) => {
                  const Icon = p.icon;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setPlatform(p.id)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                        platform === p.id ? p.active : "border-border bg-secondary hover:bg-secondary/80"
                      }`}
                    >
                      <Icon className={`w-7 h-7 ${platform === p.id ? p.color : "text-muted-foreground"}`} />
                      <span className={`text-xs font-medium ${platform === p.id ? "text-foreground" : "text-muted-foreground"}`}>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Style */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm"><Film className="w-4 h-4 text-primary" /> Visual Style</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-5 gap-2">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setStyle(s.id)}
                    className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border-2 transition-all ${
                      style === s.id ? "border-primary bg-primary/10" : "border-border bg-secondary hover:bg-secondary/80"
                    }`}
                  >
                    <span className="text-xl">{s.icon}</span>
                    <span className={`text-xs font-semibold ${style === s.id ? "text-primary" : "text-muted-foreground"}`}>{s.label}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Voice + Duration — side by side */}
          <div className="grid grid-cols-2 gap-4">
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm"><Mic className="w-4 h-4 text-primary" /> Voice Style</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1.5">
                  {VOICES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setVoiceStyle(v.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-left ${
                        voiceStyle === v.id ? "border-primary bg-primary/10" : "border-border bg-secondary hover:bg-secondary/80"
                      }`}
                    >
                      <span className={`text-sm font-medium ${voiceStyle === v.id ? "text-primary" : "text-foreground"}`}>{v.label}</span>
                      <span className="text-xs text-muted-foreground">{v.desc}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm"><Clock className="w-4 h-4 text-primary" /> Duration</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {DURATIONS.map((d) => (
                    <button
                      key={d.value}
                      onClick={() => setDuration(d.value)}
                      className={`w-full flex items-center justify-between px-4 py-4 rounded-xl border-2 transition-all ${
                        duration === d.value ? "border-primary bg-primary/10" : "border-border bg-secondary hover:bg-secondary/80"
                      }`}
                    >
                      <span className={`text-2xl font-bold ${duration === d.value ? "text-primary" : "text-foreground"}`}>{d.label}</span>
                      <span className="text-sm text-muted-foreground">{d.desc}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Button
            size="lg"
            className="w-full font-bold text-base py-6"
            onClick={handleGenerate}
            disabled={!prompt.trim() || createReel.isPending}
          >
            <Sparkles className="w-5 h-5 mr-2" />
            Generate Reel
          </Button>
        </div>
      ) : (
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-xl">Generating Your Reel</CardTitle>
            <CardDescription>AI is working on your visuals and script...</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-mono font-bold text-primary">{Math.round(progress)}%</span>
              </div>
              <Progress value={progress} className="h-3" />
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              <AnimatePresence initial={false}>
                {events.map((e, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex items-center gap-3 text-sm py-2 px-3 bg-secondary rounded-lg"
                  >
                    {getEventIcon(e, i === events.length - 1)}
                    <span className={
                      e.type === "done" ? "text-green-400 font-semibold" :
                      e.type === "error" ? "text-red-400" : "text-foreground"
                    }>
                      {getEventLabel(e)}
                    </span>
                  </motion.div>
                ))}
              </AnimatePresence>
              {events.length === 0 && (
                <div className="flex items-center gap-3 text-sm py-2 px-3 bg-secondary rounded-lg">
                  <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
                  <span>Starting generation...</span>
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground text-center">Takes 30–90 seconds depending on complexity</p>
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
