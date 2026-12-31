import type { Player } from "./money.ts";

export interface Game {
  buyInCents: number;
  symbol: string;
  /** The first player is always the user, who holds the money. */
  players: Player[];
}

export interface PastGame {
  id: string;
  endedAt: string;
  symbol: string;
  pot: number;
  results: { name: string; paidIn: number; net: number }[];
}

const GAME_KEY = "poker-bank:game";
const HISTORY_KEY = "poker-bank:history";

// crypto.randomUUID is missing on plain-http LAN addresses, so don't rely on it.
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export function newPlayer(name: string): Player {
  return { id: newId(), name, buyIns: 1, chips: "", settledNet: null };
}

export function defaultGame(): Game {
  return {
    buyInCents: 500,
    symbol: "$",
    players: Array.from({ length: 6 }, (_, i) => newPlayer(i === 0 ? "You" : `Player ${i + 1}`)),
  };
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store (private mode, full disk). */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Fields that games saved by the first version may still carry. */
interface OldGame {
  bankerId?: string | null;
  chipsPerBuyIn?: number | null;
}

export function loadGame(): Game {
  const g = read(GAME_KEY) as (Game & OldGame) | null;
  const ok =
    g &&
    Number.isInteger(g.buyInCents) &&
    g.buyInCents > 0 &&
    Array.isArray(g.players) &&
    g.players.length > 0 &&
    g.players.every((p) => p && typeof p.name === "string" && typeof p.chips === "string" && p.buyIns >= 1);
  if (!ok) return defaultGame();

  let players = g.players;
  const seat = players.findIndex((p) => p.id === g.bankerId);
  if (seat > 0) players = [players[seat]!, ...players.toSpliced(seat, 1)];
  // Old counts in non-cash chips would be misread as money.
  if (g.chipsPerBuyIn) players = players.map((p) => ({ ...p, chips: "", settledNet: null }));
  if (players[0]!.name === "Player 1") players = players.with(0, { ...players[0]!, name: "You" });
  return { buyInCents: g.buyInCents, symbol: g.symbol ?? "$", players };
}

export const saveGame = (g: Game) => write(GAME_KEY, g);

export function loadHistory(): PastGame[] {
  const h = read(HISTORY_KEY);
  return Array.isArray(h) ? h.filter((g) => g && Array.isArray(g.results)) : [];
}

export const saveHistory = (h: PastGame[]) => write(HISTORY_KEY, h);
