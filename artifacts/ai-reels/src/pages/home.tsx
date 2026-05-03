import { useGetReelStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Link } from "wouter";
import { SiYoutube, SiTiktok, SiFacebook } from "react-icons/si";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { cleanPrompt } from "@/lib/utils";

export default function Home() {
  const { data: stats, isLoading } = useGetReelStats();

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div>
          <Skeleton className="h-10 w-48 mb-2" />
          <Skeleton className="h-5 w-64" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-32" />)}
        </div>
      </div>
    );
  }

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <motion.div 
      className="space-y-10"
      variants={container}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={item}>
        <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">Studio Dashboard</h1>
        <p className="text-muted-foreground mt-2 text-lg">Your cinematic creations at a glance.</p>
      </motion.div>

      <motion.div variants={item} className="grid gap-6 md:grid-cols-3">
        <Card className="bg-card border-border overflow-hidden relative group">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Generated</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold">{stats?.totalReels || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">reels across all platforms</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border overflow-hidden relative group">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Completed</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-green-500">{stats?.completedReels || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">ready to download</p>
          </CardContent>
        </Card>
        <Card className="bg-card border-border overflow-hidden relative group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Generating</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold text-blue-500">{stats?.generatingReels || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">currently rendering</p>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item} className="grid gap-6 md:grid-cols-2">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle>Platform Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-red-500/10 text-red-500 rounded-lg">
                <SiYoutube className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between mb-1">
                  <span className="font-medium">YouTube Shorts</span>
                  <span className="text-muted-foreground">{stats?.byPlatform?.youtube || 0}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-red-500 rounded-full" style={{ width: `${(stats?.byPlatform?.youtube || 0) / Math.max(1, stats?.totalReels || 1) * 100}%` }} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="p-3 bg-cyan-500/10 text-cyan-500 rounded-lg">
                <SiTiktok className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between mb-1">
                  <span className="font-medium">TikTok</span>
                  <span className="text-muted-foreground">{stats?.byPlatform?.tiktok || 0}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-cyan-500 rounded-full" style={{ width: `${(stats?.byPlatform?.tiktok || 0) / Math.max(1, stats?.totalReels || 1) * 100}%` }} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-600/10 text-blue-600 rounded-lg">
                <SiFacebook className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between mb-1">
                  <span className="font-medium">Facebook Reels</span>
                  <span className="text-muted-foreground">{stats?.byPlatform?.facebook || 0}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(stats?.byPlatform?.facebook || 0) / Math.max(1, stats?.totalReels || 1) * 100}%` }} />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border flex flex-col justify-center items-center p-8 text-center">
          <div className="w-16 h-16 bg-primary/20 text-primary rounded-2xl flex items-center justify-center mb-6">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinelinejoin="round"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2" ry="2"/></svg>
          </div>
          <h3 className="text-2xl font-bold mb-2">Ready to create?</h3>
          <p className="text-muted-foreground mb-6">Turn your ideas into engaging video content in seconds.</p>
          <Button asChild size="lg" className="w-full sm:w-auto font-bold">
            <Link href="/create">Create New Reel</Link>
          </Button>
        </Card>
      </motion.div>
      
      {stats?.recentReels && stats.recentReels.length > 0 && (
        <motion.div variants={item}>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold">Recent Projects</h2>
            <Button variant="link" asChild>
              <Link href="/library">View All</Link>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {stats.recentReels.slice(0, 4).map(reel => (
              <Link key={reel.id} href={`/reel/${reel.id}`}>
                <Card className="group cursor-pointer hover:border-primary transition-colors bg-card h-full flex flex-col">
                  <div className="aspect-[9/16] bg-secondary w-full relative overflow-hidden rounded-t-xl">
                    {reel.frames && reel.frames.length > 0 ? (
                      <img src={`data:image/jpeg;base64,${reel.frames[0]}`} alt="Frame" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground">No Preview</div>
                    )}
                    <div className="absolute top-2 right-2">
                      <Badge variant={reel.status === 'completed' ? 'default' : reel.status === 'failed' ? 'destructive' : 'secondary'} className={reel.status === 'completed' ? 'bg-green-500 text-white' : ''}>
                        {reel.status}
                      </Badge>
                    </div>
                  </div>
                  <CardContent className="p-4 flex-1 flex flex-col">
                    <p className="font-medium line-clamp-2 mb-2 flex-1 text-sm">{cleanPrompt(reel.prompt)}</p>
                    <div className="flex justify-between items-center text-xs text-muted-foreground mt-auto">
                      <span className="capitalize">{reel.platform}</span>
                      <span>{reel.duration}s</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
