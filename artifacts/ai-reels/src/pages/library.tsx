import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListReels,
  useDeleteReel,
  getListReelsQueryKey,
  getGetReelStatsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { cleanPrompt } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import { Trash2, Search, Play, Film, PlusCircle, Clock, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const PLATFORM_ICONS = {
  youtube: { Icon: SiYoutube, color: "text-red-500" },
  tiktok: { Icon: SiTiktok, color: "text-cyan-400" },
  facebook: { Icon: SiFacebook, color: "text-blue-500" },
};

const STATUS_CONFIG = {
  completed: { label: "Completed", class: "bg-green-500/15 text-green-400 border-green-500/30" },
  generating: { label: "Generating", class: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30 animate-pulse" },
  pending: { label: "Pending", class: "bg-muted text-muted-foreground border-border" },
  failed: { label: "Failed", class: "bg-red-500/15 text-red-400 border-red-500/30" },
};

const PLATFORM_FILTERS = ["all", "youtube", "tiktok", "facebook"] as const;
const STYLE_FILTERS = ["all", "cinematic", "cartoon", "documentary", "motivational", "educational"] as const;

export default function Library() {
  const { data: reels = [], isLoading } = useListReels();
  const deleteReel = useDeleteReel();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<typeof PLATFORM_FILTERS[number]>("all");
  const [styleFilter, setStyleFilter] = useState<typeof STYLE_FILTERS[number]>("all");

  const handleDelete = async (id: number) => {
    try {
      await deleteReel.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getListReelsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetReelStatsQueryKey() });
      toast({ title: "Reel deleted" });
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  };

  const filtered = reels.filter((r) => {
    const matchSearch = !search || r.prompt.toLowerCase().includes(search.toLowerCase()) || (r.title ?? "").toLowerCase().includes(search.toLowerCase());
    const matchPlatform = platformFilter === "all" || r.platform === platformFilter;
    const matchStyle = styleFilter === "all" || r.style === styleFilter;
    return matchSearch && matchPlatform && matchStyle;
  });

  return (
    <motion.div className="space-y-8" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">My Reels</h1>
          <p className="text-muted-foreground mt-2 text-lg">{reels.length} reel{reels.length !== 1 ? "s" : ""} in your library</p>
        </div>
        <Button asChild>
          <Link href="/create">
            <PlusCircle className="w-4 h-4 mr-2" />
            New Reel
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            data-testid="input-search"
            placeholder="Search by prompt or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 bg-secondary border-border"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {PLATFORM_FILTERS.map((p) => (
            <button
              key={p}
              data-testid={`button-filter-platform-${p}`}
              onClick={() => setPlatformFilter(p)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all capitalize ${
                platformFilter === p ? "bg-primary/20 border-primary text-primary" : "border-border bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {p === "all" ? "All Platforms" : p}
            </button>
          ))}
          <div className="w-px bg-border mx-1" />
          {STYLE_FILTERS.map((s) => (
            <button
              key={s}
              data-testid={`button-filter-style-${s}`}
              onClick={() => setStyleFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all capitalize ${
                styleFilter === s ? "bg-primary/20 border-primary text-primary" : "border-border bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {s === "all" ? "All Styles" : s}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="aspect-[9/16] bg-secondary rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center mb-4">
            <Film className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold mb-2">{reels.length === 0 ? "No reels yet" : "No results found"}</h3>
          <p className="text-muted-foreground mb-6">{reels.length === 0 ? "Create your first AI reel to get started." : "Try adjusting your filters."}</p>
          {reels.length === 0 && (
            <Button asChild>
              <Link href="/create">Create Reel</Link>
            </Button>
          )}
        </div>
      ) : (
        <motion.div
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
        >
          {filtered.map((reel) => {
            const platformConfig = PLATFORM_ICONS[reel.platform as keyof typeof PLATFORM_ICONS];
            const statusConfig = STATUS_CONFIG[reel.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.pending;
            const PlatformIcon = platformConfig?.Icon;

            return (
              <motion.div
                key={reel.id}
                data-testid={`card-reel-${reel.id}`}
                variants={{ hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1 } }}
                className="group relative"
              >
                <Link href={`/reel/${reel.id}`}>
                  <Card className="overflow-hidden cursor-pointer hover:border-primary/50 transition-all duration-300 bg-card border-border">
                    <div className="aspect-[9/16] bg-secondary relative overflow-hidden">
                      {reel.frames && reel.frames.length > 0 ? (
                        <img
                          src={reel.frames[0]}
                          alt={cleanPrompt(reel.title ?? reel.prompt)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
                          {reel.status === "generating" ? (
                            <>
                              <Loader2 className="w-8 h-8 animate-spin text-primary" />
                              <span className="text-xs">Generating...</span>
                            </>
                          ) : (
                            <>
                              <Film className="w-8 h-8" />
                              <span className="text-xs">No preview</span>
                            </>
                          )}
                        </div>
                      )}

                      {/* Overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-12 h-12 bg-white/20 backdrop-blur rounded-full flex items-center justify-center">
                          <Play className="w-5 h-5 text-white fill-white" />
                        </div>
                      </div>

                      {/* Top badges */}
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                        {PlatformIcon && (
                          <div className={`w-7 h-7 rounded-full bg-black/50 backdrop-blur flex items-center justify-center ${platformConfig.color}`}>
                            <PlatformIcon className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <Badge className={`text-xs border ${statusConfig.class}`}>
                          {statusConfig.label}
                        </Badge>
                      </div>

                      {/* Duration */}
                      <div className="absolute bottom-2 right-2">
                        <div className="flex items-center gap-1 px-2 py-0.5 bg-black/60 backdrop-blur rounded-full text-xs text-white">
                          <Clock className="w-3 h-3" />
                          {reel.duration}s
                        </div>
                      </div>
                    </div>
                    <CardContent className="p-3">
                      <p className="text-xs font-medium line-clamp-2 text-foreground/90">
                        {cleanPrompt(reel.title ?? reel.prompt)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 capitalize">{reel.style}</p>
                    </CardContent>
                  </Card>
                </Link>

                {/* Delete button */}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button
                      data-testid={`button-delete-${reel.id}`}
                      className="absolute top-10 right-2 w-7 h-7 bg-black/60 hover:bg-red-500/80 backdrop-blur rounded-full items-center justify-center hidden group-hover:flex transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-white" />
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="bg-card border-border">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Reel?</AlertDialogTitle>
                      <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleDelete(reel.id)} className="bg-red-500 hover:bg-red-600">
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
}
