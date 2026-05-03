import { useGetReelStats } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "wouter";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { Sparkles, Film, CheckCircle2, Loader2, Plus } from "lucide-react";
import { cleanPrompt } from "@/lib/utils";

const PLATFORM_ICON: Record<string, React.ElementType> = {
  youtube: SiYoutube, tiktok: SiTiktok, facebook: SiFacebook,
};
const PLATFORM_COLOR: Record<string, string> = {
  youtube: "text-red-500", tiktok: "text-cyan-400", facebook: "text-blue-500",
};

export default function Home() {
  const { data: stats, isLoading } = useGetReelStats();

  if (isLoading) return (
    <div className="space-y-8">
      <Skeleton className="h-48 w-full rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-3">{[1,2,3].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
    </div>
  );

  const total = stats?.totalReels ?? 0;
  const completed = stats?.completedReels ?? 0;
  const generating = stats?.generatingReels ?? 0;
  const yt = stats?.byPlatform?.youtube ?? 0;
  const tt = stats?.byPlatform?.tiktok ?? 0;
  const fb = stats?.byPlatform?.facebook ?? 0;
  const maxPlat = Math.max(1, yt, tt, fb);

  return (
    <motion.div className="space-y-8" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>

      {/* Hero banner */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-primary/20 via-primary/5 to-background border border-primary/20 p-8">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-primary text-sm font-medium">
              <Sparkles className="w-4 h-4" />
              <span>ReelStudio AI</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Create AI-Powered<br />
              <span className="bg-gradient-to-r from-primary to-purple-400 bg-clip-text text-transparent">
                Short-Form Videos
              </span>
            </h1>
            <p className="text-muted-foreground max-w-sm">
              Type a prompt — get a cinematic reel ready for TikTok, YouTube Shorts & Facebook Reels.
            </p>
          </div>
          <Button asChild size="lg" className="font-bold shrink-0 px-6 shadow-lg shadow-primary/20">
            <Link href="/create">
              <Plus className="w-5 h-5 mr-2" />Create New Video
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Reels", value: total, color: "text-foreground", bg: "from-white/5 to-white/0", icon: Film },
          { label: "Completed", value: completed, color: "text-green-400", bg: "from-green-500/10 to-green-500/0", icon: CheckCircle2 },
          { label: "Generating", value: generating, color: "text-yellow-400", bg: "from-yellow-500/10 to-yellow-500/0", icon: Loader2 },
        ].map(({ label, value, color, bg, icon: Icon }) => (
          <Card key={label} className={`bg-gradient-to-br ${bg} border-border`}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`p-2 rounded-lg bg-white/5 ${color}`}>
                <Icon className={`w-5 h-5 ${label === "Generating" && value > 0 ? "animate-spin" : ""}`} />
              </div>
              <div>
                <div className={`text-2xl font-bold ${color}`}>{value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Platform breakdown */}
      <Card className="border-border">
        <CardContent className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Platform Breakdown</h2>
          {[
            { Icon: SiYoutube, label: "YouTube Shorts", count: yt, color: "bg-red-500",  text: "text-red-500" },
            { Icon: SiTiktok,  label: "TikTok",         count: tt, color: "bg-cyan-400", text: "text-cyan-400" },
            { Icon: SiFacebook,label: "Facebook Reels", count: fb, color: "bg-blue-500", text: "text-blue-500" },
          ].map(({ Icon, label, count, color, text }) => (
            <div key={label} className="flex items-center gap-3">
              <Icon className={`w-4 h-4 shrink-0 ${text}`} />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium">{label}</span>
                  <span className="text-muted-foreground font-mono">{count}</span>
                </div>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                  <motion.div
                    className={`h-full ${color} rounded-full`}
                    initial={{ width: 0 }}
                    animate={{ width: `${(count / maxPlat) * 100}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Recent reels */}
      {stats?.recentReels && stats.recentReels.length > 0 && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold">Recent Reels</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/library">View All</Link>
            </Button>
          </div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            {stats.recentReels.slice(0, 4).map((reel) => {
              const PIcon = PLATFORM_ICON[reel.platform ?? "tiktok"] ?? SiTiktok;
              const pColor = PLATFORM_COLOR[reel.platform ?? "tiktok"] ?? "text-cyan-400";
              const thumb = reel.frames?.[0];
              return (
                <Link key={reel.id} href={`/reel/${reel.id}`}>
                  <div className="group rounded-xl border border-border bg-card overflow-hidden cursor-pointer hover:border-primary/50 transition-colors">
                    <div className="aspect-[9/16] relative overflow-hidden bg-secondary">
                      {thumb ? (
                        <img src={thumb} alt="preview" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Film className="w-8 h-8 text-muted-foreground/40" />
                        </div>
                      )}
                      <div className="absolute top-2 left-2">
                        <PIcon className={`w-3.5 h-3.5 ${pColor} drop-shadow`} />
                      </div>
                      <div className="absolute top-2 right-2">
                        <Badge className={`text-[10px] px-1.5 py-0 ${
                          reel.status === "completed"  ? "bg-green-500/20 text-green-400 border border-green-500/30" :
                          reel.status === "generating" ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30" :
                          "bg-secondary text-muted-foreground border border-border"
                        }`}>
                          {reel.status}
                        </Badge>
                      </div>
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-medium line-clamp-2 text-foreground/90 leading-tight">
                        {cleanPrompt(reel.title ?? reel.prompt)}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-1 capitalize">{reel.style} · {reel.duration}s</p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty state */}
      {(!stats?.recentReels || stats.recentReels.length === 0) && (
        <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Film className="w-8 h-8 text-primary/60" />
          </div>
          <div>
            <h3 className="text-lg font-semibold">No reels yet</h3>
            <p className="text-muted-foreground text-sm mt-1">Create your first AI video reel</p>
          </div>
          <Button asChild>
            <Link href="/create"><Plus className="w-4 h-4 mr-2" />Create First Reel</Link>
          </Button>
        </div>
      )}
    </motion.div>
  );
}
