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

const STYLE_GRADIENTS: Record<string, [string, string]> = {
  cinematic: ["#0a0a1a", "#1a1040"],
  cartoon:   ["#1a0a3a", "#3a1a6a"],
  documentary: ["#0a1a0a", "#1a2a1a"],
  motivational: ["#1a0a00", "#3a1a00"],
  educational: ["#001a1a", "#002a3a"],
};

function makePlaceholderFrame(description: string, style: string, index: number): string {
  const [bg1, bg2] = STYLE_GRADIENTS[style] ?? ["#0a0a1a", "#1a1040"];
  const words = description.slice(0, 80).split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 22) { lines.push(cur.trim()); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur.trim());
  const textLines = lines.slice(0, 4).map((l, i) =>
    `<text x="512" y="${460 + i * 38}" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-size="28" font-family="sans-serif">${l}</text>`
  ).join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="576" height="1024" viewBox="0 0 576 1024">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
  </defs>
  <rect width="576" height="1024" fill="url(#g)"/>
  <circle cx="288" cy="300" r="120" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
  <circle cx="288" cy="300" r="80" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
  <text x="288" y="315" text-anchor="middle" fill="rgba(255,255,255,0.5)" font-size="64">🎬</text>
  <text x="288" y="400" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="20" font-family="sans-serif">Scene ${index + 1}</text>
  ${textLines}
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
    let scenes: Array<{ description: string; narration: string }> = [{ description: existing.prompt, narration: existing.prompt }];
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
