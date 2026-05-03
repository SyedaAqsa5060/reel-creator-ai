import { pgTable, text, serial, timestamp, integer, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const reelsTable = pgTable("reels", {
  id: serial("id").primaryKey(),
  prompt: text("prompt").notNull(),
  title: text("title"),
  description: text("description"),
  platform: text("platform").notNull().default("youtube"),
  style: text("style").notNull().default("cinematic"),
  voiceStyle: text("voice_style").notNull().default("narrator"),
  status: text("status").notNull().default("pending"),
  frames: json("frames").$type<string[]>().notNull().default([]),
  audioBase64: text("audio_base64"),
  script: text("script"),
  duration: integer("duration").notNull().default(30),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertReelSchema = createInsertSchema(reelsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertReel = z.infer<typeof insertReelSchema>;
export type Reel = typeof reelsTable.$inferSelect;
