// All money is held in whole cents so totals never drift.

export interface Player {
  id: string;
  name: string;
  /** Number of buy-ins, counting the first one. */
  buyIns: number;
  /** Final chip count exactly as typed; empty until counted. */
  chips: string;
  /** The net amount that was marked as settled. Stops matching if the numbers change. */
  settledNet: number | null;
}

export interface Result {
  player: Player;
  paidIn: number;
  /** Cash value of the final chips, or null if not counted yet. */
  cashOut: number | null;
  /** Positive: the player is owed money. Negative: the player owes. */
  net: number | null;
}

export interface Summary {
  results: Result[];
  pot: number;
  counted: number;
  uncounted: number;
  /** Counted minus pot. */
  difference: number;
}

/** Reads a non-negative number. Accepts 1,250 and 12.50 and 12,50. Null if unreadable. */
export function parseAmount(text: string): number | null {
  let t = text.trim();
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replaceAll(",", "");
  else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return n <= 1e9 ? n : null;
}

export function parseCents(text: string): number | null {
  const n = parseAmount(text);
  return n === null ? null : Math.round(n * 100);
}

export function summarize(players: Player[], buyInCents: number): Summary {
  const results = players.map((player): Result => {
    const paidIn = player.buyIns * buyInCents;
    const cashOut = parseCents(player.chips);
    return { player, paidIn, cashOut, net: cashOut === null ? null : cashOut - paidIn };
  });
  const pot = results.reduce((a, r) => a + r.paidIn, 0);
  const counted = results.reduce((a, r) => a + (r.cashOut ?? 0), 0);
  return {
    results,
    pot,
    counted,
    uncounted: results.filter((r) => r.cashOut === null).length,
    difference: counted - pot,
  };
}

export function formatMoney(cents: number, symbol: string): string {
  const abs = Math.abs(cents);
  const digits = abs % 100 === 0 ? 0 : 2;
  return (
    symbol +
    (abs / 100).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
  );
}
