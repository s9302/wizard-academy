// How hard the bots are, for the rooms that have them (tag, infection, the
// battle royale and the rest). The room's setting; medium is how they always were.
// Each number scales one thing a bot does:
//   aim: how far off its shots wander (RoyaleBot: AIM_ERROR)
//   reaction: the wait after each shot or spell (RoyaleBot: REACTION_MS)
//   sight: how far it spots someone (RoyaleBot: SIGHT_RANGE)
//   speed: how fast it runs and flies while chasing (ChaseBot)
import type { BotLevel } from "./protocol.ts";

export type BotTuning = { aim: number; reaction: number; sight: number; speed: number };

export const BOT_TUNING: Record<BotLevel, BotTuning> = {
  easy: { aim: 2.2, reaction: 1.7, sight: 24, speed: 0.88 },
  medium: { aim: 1, reaction: 1, sight: 34, speed: 1 },
  hard: { aim: 0.45, reaction: 0.6, sight: 42, speed: 1.12 },
};

export const BOT_LEVEL_NAMES: Record<BotLevel, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
