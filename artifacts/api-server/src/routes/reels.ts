import { Router, type IRouter, type Request, type Response } from "express";
import { eq, sql } from "drizzle-orm";
import { db, reelsTable } from "@workspace/db";
import {
  CreateReelBody,
  UpdateReelBody,
  GetReelParams,
  UpdateReelParams,
  DeleteReelParams,
  GenerateReelParams,
  ListReelsResponse,
  GetReelResponse,
  UpdateReelResponse,
  GenerateReelResponse,
  GetReelStatsResponse,
} from "@workspace/api-zod";
import { generateImageBuffer } from "@workspace/integrations-openai-ai-server";
import { openai } from "@workspace/integrations-openai-ai-server";

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.replace(/[<>&"]/g, " ").split(" ").filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (lines.length >= maxLines) break;
    if ((cur + " " + w).trim().length > maxChars) { if (cur) lines.push(cur.trim()); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur && lines.length < maxLines) lines.push(cur.trim());
  return lines;
}

function makePlaceholderFrame(description: string, style: string, index: number): string {
  // Scene-varied palettes — each scene gets a distinct mood
  const palettes: Record<string, Array<{ bg1: string; bg2: string; bg3: string; accent: string; glow: string }>> = {
    cinematic: [
      { bg1: "#050510", bg2: "#0d0d2e", bg3: "#1a0d3a", accent: "#6c63ff", glow: "rgba(108,99,255,0.3)" },
      { bg1: "#0d0500", bg2: "#2a1000", bg3: "#3d1500", accent: "#ff6b35", glow: "rgba(255,107,53,0.3)" },
      { bg1: "#001020", bg2: "#003050", bg3: "#004070", accent: "#00d4ff", glow: "rgba(0,212,255,0.3)" },
      { bg1: "#100510", bg2: "#2a0a2a", bg3: "#3d0d3d", accent: "#e040fb", glow: "rgba(224,64,251,0.3)" },
    ],
    motivational: [
      { bg1: "#1a0500", bg2: "#3d1200", bg3: "#6b2100", accent: "#ff9500", glow: "rgba(255,149,0,0.4)" },
      { bg1: "#001a05", bg2: "#003d12", bg3: "#006b21", accent: "#00e676", glow: "rgba(0,230,118,0.4)" },
      { bg1: "#0d001a", bg2: "#250040", bg3: "#3d0070", accent: "#d500f9", glow: "rgba(213,0,249,0.4)" },
      { bg1: "#001020", bg2: "#00253d", bg3: "#003d6b", accent: "#2979ff", glow: "rgba(41,121,255,0.4)" },
    ],
    cartoon: [
      { bg1: "#1a0030", bg2: "#3d0070", bg3: "#6a00c0", accent: "#f72585", glow: "rgba(247,37,133,0.5)" },
      { bg1: "#001a30", bg2: "#003d70", bg3: "#006ac0", accent: "#4cc9f0", glow: "rgba(76,201,240,0.5)" },
      { bg1: "#001a10", bg2: "#003d25", bg3: "#006a40", accent: "#06d6a0", glow: "rgba(6,214,160,0.5)" },
      { bg1: "#1a1500", bg2: "#3d3200", bg3: "#6a5500", accent: "#ffd60a", glow: "rgba(255,214,10,0.5)" },
    ],
    documentary: [
      { bg1: "#080808", bg2: "#141414", bg3: "#1e1e1e", accent: "#e0e0e0", glow: "rgba(224,224,224,0.2)" },
      { bg1: "#0a0c08", bg2: "#161a10", bg3: "#202818", accent: "#a5c882", glow: "rgba(165,200,130,0.25)" },
      { bg1: "#08080c", bg2: "#10101e", bg3: "#18182a", accent: "#8899cc", glow: "rgba(136,153,204,0.25)" },
      { bg1: "#0c0a08", bg2: "#1e1810", bg3: "#2a2218", accent: "#c8a882", glow: "rgba(200,168,130,0.25)" },
    ],
    educational: [
      { bg1: "#001030", bg2: "#002060", bg3: "#003090", accent: "#4db8ff", glow: "rgba(77,184,255,0.35)" },
      { bg1: "#001520", bg2: "#003040", bg3: "#004060", accent: "#00e5ff", glow: "rgba(0,229,255,0.35)" },
      { bg1: "#100030", bg2: "#200060", bg3: "#300090", accent: "#b388ff", glow: "rgba(179,136,255,0.35)" },
      { bg1: "#001a10", bg2: "#003020", bg3: "#005030", accent: "#69f0ae", glow: "rgba(105,240,174,0.35)" },
    ],
  };

  const stylePals = palettes[style] ?? palettes.cinematic;
  const pal = stylePals[index % stylePals.length];

  // Scene visual elements based on style + index variation
  const sceneVariants = index % 4;

  const buildDecor = () => {
    if (style === "cinematic") {
      return `
  <!-- letterbox bars -->
  <rect x="0" y="0" width="576" height="80" fill="rgba(0,0,0,0.8)"/>
  <rect x="0" y="944" width="576" height="80" fill="rgba(0,0,0,0.8)"/>
  <!-- light leak -->
  <ellipse cx="${sceneVariants < 2 ? 50 : 526}" cy="${150 + sceneVariants * 80}" rx="120" ry="200" fill="${pal.glow}" opacity="0.5"/>
  <!-- horizon line -->
  <line x1="0" y1="512" x2="576" y2="512" stroke="${pal.accent}" stroke-width="0.5" opacity="0.3"/>
  <!-- vignette rings -->
  <ellipse cx="288" cy="512" rx="350" ry="600" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="80"/>
  <!-- focal point -->
  <circle cx="288" cy="${300 + sceneVariants * 30}" r="180" fill="none" stroke="${pal.accent}" stroke-width="0.8" opacity="0.25" stroke-dasharray="8 12"/>
  <circle cx="288" cy="${300 + sceneVariants * 30}" r="90" fill="${pal.glow}" opacity="0.15"/>`;
    }
    if (style === "motivational") {
      const rays = Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * Math.PI * 2;
        const x2 = 288 + Math.cos(angle) * 700;
        const y2 = 420 + Math.sin(angle) * 700;
        return `<line x1="288" y1="420" x2="${x2.toFixed(0)}" y2="${y2.toFixed(0)}" stroke="${pal.accent}" stroke-width="1.5" opacity="${0.05 + (i % 3) * 0.03}"/>`;
      }).join("\n  ");
      return `
  ${rays}
  <circle cx="288" cy="420" r="200" fill="${pal.glow}" opacity="0.2"/>
  <circle cx="288" cy="420" r="120" fill="${pal.glow}" opacity="0.2"/>
  <circle cx="288" cy="420" r="60" fill="${pal.glow}" opacity="0.3"/>
  <polygon points="288,${300 + sceneVariants * 10} ${228 + sceneVariants * 5},${430} ${348 - sceneVariants * 5},${430}" fill="${pal.accent}" opacity="0.6"/>`;
    }
    if (style === "cartoon") {
      const bubbles = Array.from({ length: 8 }, (_, i) => {
        const cx = 80 + (i % 4) * 120 + (i > 3 ? 60 : 0);
        const cy = 150 + (i < 4 ? 0 : 400) + Math.sin(i) * 40;
        const r = 20 + (i % 3) * 25;
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${pal.accent}" opacity="${0.08 + (i % 3) * 0.04}"/>`;
      }).join("\n  ");
      return `
  ${bubbles}
  <rect x="80" y="350" width="416" height="240" rx="30" fill="${pal.glow}" opacity="0.15"/>
  <rect x="100" y="370" width="376" height="200" rx="20" fill="none" stroke="${pal.accent}" stroke-width="3" opacity="0.3"/>
  <!-- star decorations -->
  <text x="60" y="280" font-size="40" opacity="0.4">${["⭐","✨","💫","🌟"][sceneVariants]}</text>
  <text x="480" y="380" font-size="30" opacity="0.4">${["💥","🎯","🔥","⚡"][sceneVariants]}</text>`;
    }
    if (style === "documentary") {
      return `
  <!-- grid overlay -->
  <line x1="192" y1="0" x2="192" y2="1024" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
  <line x1="384" y1="0" x2="384" y2="1024" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
  <line x1="0" y1="341" x2="576" y2="341" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
  <line x1="0" y1="683" x2="576" y2="683" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
  <!-- subject area -->
  <rect x="138" y="200" width="300" height="380" rx="4" fill="none" stroke="${pal.accent}" stroke-width="1" opacity="0.4" stroke-dasharray="4 8"/>
  <!-- corner marks -->
  <polyline points="138,220 138,200 158,200" fill="none" stroke="${pal.accent}" stroke-width="2" opacity="0.6"/>
  <polyline points="418,200 438,200 438,220" fill="none" stroke="${pal.accent}" stroke-width="2" opacity="0.6"/>
  <polyline points="138,560 138,580 158,580" fill="none" stroke="${pal.accent}" stroke-width="2" opacity="0.6"/>
  <polyline points="418,580 438,580 438,560" fill="none" stroke="${pal.accent}" stroke-width="2" opacity="0.6"/>
  <!-- REC indicator -->
  <circle cx="520" cy="100" r="8" fill="#ff3b30" opacity="0.9"/>
  <text x="536" y="105" font-size="14" fill="rgba(255,255,255,0.7)" font-family="monospace">REC</text>
  <!-- timecode -->
  <text x="30" y="105" font-size="13" fill="rgba(255,255,255,0.5)" font-family="monospace">00:${String(index * 8).padStart(2,"0")}:00:00</text>`;
    }
    // educational
    return `
  <!-- header bar -->
  <rect x="0" y="0" width="576" height="120" fill="${pal.accent}" opacity="0.12"/>
  <rect x="0" y="116" width="576" height="4" fill="${pal.accent}" opacity="0.6"/>
  <!-- content area -->
  <rect x="40" y="180" width="496" height="560" rx="12" fill="rgba(255,255,255,0.04)" stroke="${pal.accent}" stroke-width="1" opacity="0.3"/>
  <!-- bullet points -->
  ${[0,1,2].map(i => `
  <circle cx="80" cy="${300 + i * 90}" r="8" fill="${pal.accent}" opacity="0.5"/>
  <rect x="102" y="${290 + i * 90}" width="${180 - i * 30}" height="8" rx="4" fill="${pal.accent}" opacity="0.2"/>
  `).join("")}
  <!-- icon area -->
  <circle cx="288" cy="500" r="70" fill="${pal.glow}" opacity="0.3"/>
  <text x="288" y="520" text-anchor="middle" font-size="60">${["📊","🔬","💡","📚"][sceneVariants]}</text>`;
  };

  // Title text wrapping
  const titleLines = wrapText(description, 20, 3);
  const titleY = 830;
  const titleSvg = titleLines.map((l, i) =>
    `<text x="288" y="${titleY + i * 42}" text-anchor="middle" fill="rgba(255,255,255,0.95)" font-size="${i === 0 ? 30 : 26}" font-weight="${i === 0 ? "bold" : "normal"}" font-family="system-ui,sans-serif">${l}</text>`
  ).join("\n  ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="576" height="1024" viewBox="0 0 576 1024">
  <defs>
    <radialGradient id="rg" cx="40%" cy="35%" r="70%">
      <stop offset="0%" stop-color="${pal.bg3}"/>
      <stop offset="60%" stop-color="${pal.bg2}"/>
      <stop offset="100%" stop-color="${pal.bg1}"/>
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <!-- background -->
  <rect width="576" height="1024" fill="url(#rg)"/>
  <!-- ambient glow blob -->
  <ellipse cx="288" cy="400" rx="280" ry="300" fill="${pal.accent}" opacity="0.06" filter="url(#blur)"/>
  ${buildDecor()}
  <!-- bottom gradient overlay for text -->
  <defs>
    <linearGradient id="btm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="transparent"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.85)"/>
    </linearGradient>
  </defs>
  <rect x="0" y="700" width="576" height="324" fill="url(#btm)"/>
  <!-- scene label -->
  <text x="30" y="790" font-size="12" fill="${pal.accent}" font-family="monospace" opacity="0.8" letter-spacing="3">SCENE ${index + 1}</text>
  <rect x="30" y="797" width="60" height="1.5" fill="${pal.accent}" opacity="0.5"/>
  <!-- title text -->
  ${titleSvg}
  <!-- style badge -->
  <rect x="30" y="975" width="${(style.length + 2) * 9}" height="28" rx="4" fill="${pal.accent}" opacity="0.2"/>
  <text x="42" y="993" font-size="12" fill="${pal.accent}" font-family="monospace" letter-spacing="1" text-transform="uppercase">${style.toUpperCase()}</text>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const router: IRouter = Router();

router.get("/reels/stats", async (req, res): Promise<void> => {
  const allReels = await db.select().from(reelsTable);

  const totalReels = allReels.length;
  const completedReels = allReels.filter((r) => r.status === "completed").length;
  const generatingReels = allReels.filter((r) => r.status === "generating").length;

  const byPlatform = {
    youtube: allReels.filter((r) => r.platform === "youtube").length,
    tiktok: allReels.filter((r) => r.platform === "tiktok").length,
    facebook: allReels.filter((r) => r.platform === "facebook").length,
  };

  const byStyle = {
    cinematic: allReels.filter((r) => r.style === "cinematic").length,
    cartoon: allReels.filter((r) => r.style === "cartoon").length,
    documentary: allReels.filter((r) => r.style === "documentary").length,
    motivational: allReels.filter((r) => r.style === "motivational").length,
    educational: allReels.filter((r) => r.style === "educational").length,
  };

  const recentReels = allReels
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  res.json(
    GetReelStatsResponse.parse({
      totalReels,
      completedReels,
      generatingReels,
      byPlatform,
      byStyle,
      recentReels,
    })
  );
});

router.get("/reels", async (req, res): Promise<void> => {
  const reels = await db
    .select()
    .from(reelsTable)
    .orderBy(sql`${reelsTable.createdAt} DESC`);
  res.json(ListReelsResponse.parse(reels));
});

router.post("/reels", async (req, res): Promise<void> => {
  const parsed = CreateReelBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [reel] = await db
    .insert(reelsTable)
    .values({
      prompt: parsed.data.prompt,
      platform: parsed.data.platform,
      style: parsed.data.style,
      voiceStyle: parsed.data.voiceStyle,
      duration: parsed.data.duration ?? 30,
      status: "pending",
      frames: [],
    })
    .returning();

  res.status(201).json(GetReelResponse.parse(reel));
});

router.get("/reels/:id", async (req, res): Promise<void> => {
  const params = GetReelParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [reel] = await db
    .select()
    .from(reelsTable)
    .where(eq(reelsTable.id, params.data.id));

  if (!reel) {
    res.status(404).json({ error: "Reel not found" });
    return;
  }

  res.json(GetReelResponse.parse(reel));
});

router.patch("/reels/:id", async (req, res): Promise<void> => {
  const params = UpdateReelParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateReelBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [reel] = await db
    .update(reelsTable)
    .set(parsed.data)
    .where(eq(reelsTable.id, params.data.id))
    .returning();

  if (!reel) {
    res.status(404).json({ error: "Reel not found" });
    return;
  }

  res.json(UpdateReelResponse.parse(reel));
});

router.delete("/reels/:id", async (req, res): Promise<void> => {
  const params = DeleteReelParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [reel] = await db
    .delete(reelsTable)
    .where(eq(reelsTable.id, params.data.id))
    .returning();

  if (!reel) {
    res.status(404).json({ error: "Reel not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/reels/:id/generate", async (req, res): Promise<void> => {
  const params = GenerateReelParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(reelsTable)
    .where(eq(reelsTable.id, params.data.id));

  if (!existing) {
    res.status(404).json({ error: "Reel not found" });
    return;
  }

  // Mark as generating
  await db
    .update(reelsTable)
    .set({ status: "generating" })
    .where(eq(reelsTable.id, params.data.id));

  // Kick off generation asynchronously
  generateReelContent(params.data.id, existing.prompt, existing.style, existing.voiceStyle, existing.duration).catch(
    async (err) => {
      req.log.error({ err, reelId: params.data.id }, "Reel generation failed");
      await db
        .update(reelsTable)
        .set({ status: "failed" })
        .where(eq(reelsTable.id, params.data.id));
    }
  );

  const [updated] = await db
    .select()
    .from(reelsTable)
    .where(eq(reelsTable.id, params.data.id));

  res.json(GenerateReelResponse.parse(updated));
});

// SSE streaming generation endpoint
router.post("/openai/reels/:id/generate-stream", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [existing] = await db
    .select()
    .from(reelsTable)
    .where(eq(reelsTable.id, id));

  if (!existing) {
    res.status(404).json({ error: "Reel not found" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const sendEvent = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await db
      .update(reelsTable)
      .set({ status: "generating" })
      .where(eq(reelsTable.id, id));

    sendEvent({ type: "status", message: "Generating script..." });

    // 1. Generate script using GPT (with fallback if budget exceeded)
    let title = existing.title ?? existing.prompt.slice(0, 60);

    // Build 4 scene variations from the prompt for fallback
    const buildFallbackScenes = (prompt: string, style: string): Array<{ description: string; narration: string }> => {
      const sceneIntros: Record<string, string[]> = {
        cinematic: ["Opening wide shot —", "Close-up detail of", "Dramatic reveal:", "Final cinematic frame —"],
        motivational: ["Rise up —", "The challenge:", "Breaking through —", "Victory moment:"],
        cartoon: ["Scene begins with", "Suddenly,", "Then discovers", "Happy ending —"],
        documentary: ["Establishing shot:", "Key subject —", "Closer look at", "In conclusion:"],
        educational: ["Introduction to", "Key concept:", "Step by step —", "Remember this:"],
      };
      const intros = sceneIntros[style] ?? sceneIntros.cinematic;
      return intros.map((intro, i) => ({
        description: `${intro} ${prompt}`,
        narration: i === 0 ? prompt : `${intro} ${prompt.slice(0, 120)}`,
      }));
    };

    let scenes: Array<{ description: string; narration: string }> = buildFallbackScenes(existing.prompt, existing.style);
    let fullNarration = existing.prompt;

    try {
      const scriptResponse = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        max_completion_tokens: 1024,
        messages: [
          {
            role: "system",
            content: `You are a creative reel scriptwriter. Generate a short, engaging script for a ${existing.style} style social media reel for ${existing.platform}, lasting ~${existing.duration} seconds. Respond ONLY with valid JSON: {"title": string, "scenes": [{"description": string, "narration": string}], "fullNarration": string}. Generate 4 scenes maximum.`,
          },
          {
            role: "user",
            content: `Create a reel script about: ${existing.prompt}`,
          },
        ],
      });

      const scriptContent = scriptResponse.choices[0]?.message?.content ?? "{}";
      const cleaned = scriptContent.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      let scriptData: { title?: string; scenes?: Array<{ description: string; narration: string }>; fullNarration?: string } = {};
      try {
        scriptData = JSON.parse(cleaned);
      } catch {
        scriptData = {};
      }
      title = scriptData.title ?? title;
      scenes = scriptData.scenes ?? scenes;
      fullNarration = scriptData.fullNarration ?? scenes.map((s) => s.narration).join(" ");
    } catch (scriptErr) {
      req.log.warn({ scriptErr }, "Script generation via AI failed, using prompt as fallback");
      sendEvent({ type: "status", message: "Script AI unavailable, using your prompt..." });
    }

    sendEvent({ type: "script", title, scenes: scenes.length });

    // 2. Generate images for each scene (max 4)
    const frameScenes = scenes.slice(0, 4);
    const framePromises: Promise<string | null>[] = frameScenes.map(async (scene, i) => {
      sendEvent({ type: "frame", index: i, total: frameScenes.length, message: `Generating scene ${i + 1}...` });
      const styleModifiers: Record<string, string> = {
        cinematic: "cinematic, film quality, dramatic lighting, high resolution",
        cartoon: "vibrant cartoon illustration, animated style, colorful",
        documentary: "realistic, documentary style, natural lighting, photographic",
        motivational: "inspiring, bright, energetic, motivational poster style",
        educational: "clean, informative, educational illustration, clear visuals",
      };
      const stylePrompt = styleModifiers[existing.style] ?? "high quality";
      try {
        const imageBuffer = await generateImageBuffer(
          `${scene.description}. Style: ${stylePrompt}. No text in image.`,
          "1024x1024"
        );
        return `data:image/png;base64,${imageBuffer.toString("base64")}`;
      } catch (imgErr) {
        req.log.warn({ imgErr, sceneIndex: i }, "Frame generation failed, using placeholder");
        return makePlaceholderFrame(scene.description, existing.style, i);
      }
    });

    const frameResults = await Promise.allSettled(framePromises);
    const frames = frameResults
      .map((r) => (r.status === "fulfilled" ? r.value : null))
      .filter((f): f is string => f !== null);
    sendEvent({ type: "frames_done", count: frames.length });

    // 3. Try audio narration (optional — not all AI proxies support TTS)
    let audioBase64: string | null = null;
    try {
      sendEvent({ type: "status", message: "Generating audio narration..." });
      const voiceMap: Record<string, string> = {
        narrator: "onyx",
        energetic: "fable",
        calm: "nova",
        dramatic: "echo",
        friendly: "alloy",
      };
      const voice = voiceMap[existing.voiceStyle] ?? "alloy";
      const ttsResponse = await openai.audio.speech.create({
        model: "tts-1",
        voice: voice as "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer",
        input: fullNarration.slice(0, 4096),
      });
      const audioBuffer = Buffer.from(await ttsResponse.arrayBuffer());
      audioBase64 = `data:audio/mp3;base64,${audioBuffer.toString("base64")}`;
      sendEvent({ type: "audio_done" });
    } catch (audioErr) {
      req.log.warn({ audioErr }, "Audio generation skipped (not supported or limit reached)");
      sendEvent({ type: "status", message: "Audio skipped — continuing..." });
    }

    // 4. Save everything
    const [updated] = await db
      .update(reelsTable)
      .set({
        status: "completed",
        title,
        script: fullNarration,
        frames,
        ...(audioBase64 ? { audioBase64 } : {}),
      })
      .where(eq(reelsTable.id, id))
      .returning();

    sendEvent({ type: "done", reel: updated });
  } catch (err) {
    req.log.error({ err, reelId: id }, "SSE reel generation failed");
    await db
      .update(reelsTable)
      .set({ status: "failed" })
      .where(eq(reelsTable.id, id));
    sendEvent({ type: "error", message: err instanceof Error ? err.message : "Generation failed" });
  }

  res.end();
});

async function generateReelContent(
  id: number,
  prompt: string,
  style: string,
  voiceStyle: string,
  duration: number
) {
  const scriptResponse = await openai.chat.completions.create({
    model: "gpt-5.4",
    max_completion_tokens: 1024,
    messages: [
      {
        role: "system",
        content: `You are a creative reel scriptwriter. Generate a short, engaging script for a ${style} style social media reel lasting approximately ${duration} seconds. Format: JSON with fields: title (string), scenes (array of {description: string, narration: string}), fullNarration (string).`,
      },
      { role: "user", content: `Create a reel about: ${prompt}` },
    ],
  });

  const scriptContent = scriptResponse.choices[0]?.message?.content ?? "{}";
  let scriptData: { title?: string; scenes?: Array<{ description: string; narration: string }>; fullNarration?: string } = {};
  try {
    scriptData = JSON.parse(scriptContent);
  } catch {
    scriptData = { title: prompt, scenes: [{ description: prompt, narration: prompt }], fullNarration: prompt };
  }

  const title = scriptData.title ?? prompt;
  const scenes = scriptData.scenes ?? [{ description: prompt, narration: prompt }];
  const fullNarration = scriptData.fullNarration ?? scenes.map((s) => s.narration).join(" ");

  const styleModifiers: Record<string, string> = {
    cinematic: "cinematic, film quality, dramatic lighting",
    cartoon: "vibrant cartoon illustration, animated style",
    documentary: "realistic, documentary style, natural lighting",
    motivational: "inspiring, bright, energetic",
    educational: "clean, informative illustration",
  };
  const stylePrompt = styleModifiers[style] ?? "high quality";

  const frameScenes = scenes.slice(0, 4);
  const frameBuffers = await Promise.all(
    frameScenes.map((scene) =>
      generateImageBuffer(`${scene.description}. Style: ${stylePrompt}. No text.`, "1024x1024")
    )
  );
  const frames = frameBuffers.map((buf) => `data:image/png;base64,${buf.toString("base64")}`);

  const voiceMap: Record<string, string> = {
    narrator: "onyx",
    energetic: "fable",
    calm: "nova",
    dramatic: "echo",
    friendly: "alloy",
  };
  const voice = voiceMap[voiceStyle] ?? "alloy";

  const ttsResponse = await openai.audio.speech.create({
    model: "tts-1",
    voice: voice as "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer",
    input: fullNarration.slice(0, 4096),
  });

  const audioBuffer = Buffer.from(await ttsResponse.arrayBuffer());
  const audioBase64 = `data:audio/mp3;base64,${audioBuffer.toString("base64")}`;

  await db
    .update(reelsTable)
    .set({
      status: "completed",
      title,
      script: fullNarration,
      frames,
      audioBase64,
    })
    .where(eq(reelsTable.id, id));
}

export default router;
