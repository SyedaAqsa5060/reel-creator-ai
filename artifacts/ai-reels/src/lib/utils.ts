import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function cleanPrompt(prompt: string): string {
  return prompt.replace(/^\[Generate all content in [^\]]+\]\s*/i, "").trim();
}
