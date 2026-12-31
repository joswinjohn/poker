import "@fontsource-variable/figtree";
import "./style.css";
import { render, type ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { formatMoney, parseCents, summarize, type Player, type Summary } from "./money.ts";
import { loadGame, loadHistory, newId, newPlayer, saveGame, saveHistory, type Game, type PastGame } from "./store.ts";

type View = "table" | "cashout";
interface Toast {
  text: string;
  undo?: () => void;
}

const SYMBOLS = ["$", "€", "£", "₹", "¥"];
const displayName = (p: { name: string }) => p.name.trim() || "Unnamed player";
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function App() {
  const [game, setGame] = useState<Game>(loadGame);
  const [history, setHistory] = useState<PastGame[]>(loadHistory);
  const [view, setView] = useState<View>("table");
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"history" | "new" | "finish" | "buyin" | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  // Layout effect: saves before paint, so closing the tab right after a tap loses nothing.
  useLayoutEffect(() => setSaveFailed(!saveGame(game)), [game]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const patch = (changes: Partial<Game>) => setGame((g) => ({ ...g, ...changes }));
  const patchPlayer = (id: string, change: (p: Player) => Partial<Player>) =>
    setGame((g) => ({ ...g, players: g.players.map((p) => (p.id === id ? { ...p, ...change(p) } : p)) }));

  const addPlayer = () => {
    const taken = new Set(game.players.map((p) => p.name.trim()));
    let n = game.players.length + 1;
    while (taken.has(`Player ${n}`)) n++;
    setGame((g) => ({ ...g, players: [...g.players, newPlayer(`Player ${n}`)] }));
  };

  const removePlayer = (player: Player) => {
    const index = game.players.findIndex((p) => p.id === player.id);
    setGame((g) => ({ ...g, players: g.players.filter((p) => p.id !== player.id) }));
    setToast({
      text: `Removed ${displayName(player)}`,
      undo: () => setGame((g) => ({ ...g, players: g.players.toSpliced(index, 0, player) })),
    });
  };

  const summary = summarize(game.players, game.buyInCents);
  const money = (cents: number) => formatMoney(cents, game.symbol);

  const startFresh = () => {
    setGame((g) => ({
      ...g,
      players: g.players.map((p) => ({ ...p, buyIns: 1, chips: "", settledNet: null })),
    }));
    show("table");
    setDialog(null);
  };

  const finishGame = () => {
    const past: PastGame = {
      id: newId(),
      endedAt: new Date().toISOString(),
      symbol: game.symbol,
      pot: summary.pot,
      results: summary.results.map((r) => ({ name: displayName(r.player), paidIn: r.paidIn, net: r.net ?? 0 })),
    };
    const next = [past, ...history];
    // Keep the current game on screen if the result could not be stored.
    if (!saveHistory(next)) {
      setDialog(null);
      setToast({ text: "This browser blocked saving. Copy the results instead." });
      return;
    }
    setHistory(next);
    startFresh();
    setToast({ text: "Game saved to past games" });
  };

  const deletePast = (past: PastGame) => {
    const next = history.filter((h) => h.id !== past.id);
    if (saveHistory(next)) setHistory(next);
  };

  const copyResults = async () => {
    try {
      await navigator.clipboard.writeText(resultsText(summary, money));
      setToast({ text: "Results copied" });
    } catch {
      setToast({ text: "This browser blocked copying." });
    }
  };

  const show = (next: View) => {
    setView(next);
    setEditing(false);
    scrollTo(0, 0);
  };

  return (
    <>
      <header class="top">
        <h1>
          <img src="/chip.svg" alt="" width="28" height="28" /> Poker Bank
        </h1>
        <button class="text" onClick={() => setDialog("history")}>Past games</button>
        <button class="text" onClick={() => setDialog("new")}>New game</button>
      </header>

      {saveFailed && (
        <p class="alert" role="alert">This browser is not saving the game. Keep this tab open until you settle up.</p>
      )}

      {view === "table" ? (
        <main class="table">
          <div class="pot">
            <span>In the bank</span>
            <strong>{money(summary.pot)}</strong>
            <button class="buyin" onClick={() => setDialog("buyin")}>
              {money(game.buyInCents)} buy-in <u>Change</u>
            </button>
          </div>
          <Players
            game={game}
            money={money}
            editing={editing}
            onPlayer={patchPlayer}
            onRemove={removePlayer}
          />
          <div class="list-actions">
            <button
              class="text"
              onClick={() => {
                addPlayer();
                setEditing(true);
              }}
            >
              Add player
            </button>
            <button class="text" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? "Done editing" : "Edit players"}
            </button>
          </div>
        </main>
      ) : (
        <CashOut summary={summary} money={money} onPlayer={patchPlayer} onCopy={copyResults} />
      )}

      <footer class="rail">
        <div>
          {view === "table" ? (
            <button class="primary" onClick={() => show("cashout")}>Cash out</button>
          ) : (
            <>
              <button class="on-rail" onClick={() => show("table")}>Back to table</button>
              <button class="primary" disabled={summary.uncounted > 0} onClick={() => setDialog("finish")}>
                Finish game
              </button>
            </>
          )}
        </div>
      </footer>

      <div class="toast-area" role="status">
        {toast && (
          <div class="toast">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>

      {dialog === "buyin" && (
        <Dialog title="Buy-in" onClose={() => setDialog(null)}>
          <BuyInForm
            game={game}
            onSave={(changes) => {
              patch(changes);
              setDialog(null);
            }}
          />
        </Dialog>
      )}
      {dialog === "history" && (
        <Dialog title="Past games" onClose={() => setDialog(null)}>
          <History history={history} onDelete={deletePast} />
        </Dialog>
      )}
      {dialog === "new" && (
        <Dialog title="Start a new game?" onClose={() => setDialog(null)}>
          <p>
            Everyone goes back to one buy-in and chip counts are cleared. Names and the buy-in stay. This game won't be
            saved; to keep it, cash out and finish the game.
          </p>
          <div class="dialog-actions">
            <button class="plain" onClick={() => setDialog(null)}>Keep playing</button>
            <button class="primary" onClick={startFresh}>Start new game</button>
          </div>
        </Dialog>
      )}
      {dialog === "finish" && (
        <Dialog title="Finish this game?" onClose={() => setDialog(null)}>
          {summary.difference !== 0 && (
            <p class="warn">
              The chip count is {money(summary.difference)} {summary.difference > 0 ? "over" : "short"}. You may want to
              recount first.
            </p>
          )}
          <p>The results go to past games, and the table resets with the same players.</p>
          <div class="dialog-actions">
            <button class="plain" onClick={() => setDialog(null)}>Go back</button>
            <button class="primary" onClick={finishGame}>Finish game</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function BuyInForm({ game, onSave }: { game: Game; onSave: (c: Partial<Game>) => void }) {
  const [amount, setAmount] = useState(String(game.buyInCents / 100));
  const [symbol, setSymbol] = useState(game.symbol);
  const cents = parseCents(amount);
  const rebought = game.players.some((p) => p.buyIns > 1);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (cents) onSave({ buyInCents: cents, symbol });
      }}
    >
      <div class="money-input">
        <select aria-label="Currency" value={symbol} onChange={(e) => setSymbol(e.currentTarget.value)}>
          {SYMBOLS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input
          aria-label="Buy-in amount"
          inputMode="decimal"
          autocomplete="off"
          autofocus
          value={amount}
          aria-invalid={!cents}
          aria-describedby="buyin-help"
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => setAmount(e.currentTarget.value)}
        />
      </div>
      <p id="buyin-help" class={cents ? "muted" : "gives"}>
        {!cents
          ? "Enter an amount above zero."
          : rebought
            ? "This also changes the buy-ins and rebuys already made."
            : "Each rebuy adds this amount again."}
      </p>
      <button class="primary" disabled={!cents}>Save buy-in</button>
    </form>
  );
}

type OnPlayer = (id: string, change: (p: Player) => Partial<Player>) => void;

function Players({ game, money, editing, onPlayer, onRemove }: {
  game: Game;
  money: (c: number) => string;
  editing: boolean;
  onPlayer: OnPlayer;
  onRemove: (p: Player) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const count = useRef(game.players.length);
  // A player added while editing gets the cursor, ready to be named.
  useLayoutEffect(() => {
    if (editing && game.players.length > count.current) {
      const last = list.current?.querySelector<HTMLInputElement>("li:last-child input");
      if (last?.value.startsWith("Player ")) last.focus();
    }
    count.current = game.players.length;
  }, [game.players.length, editing]);

  return (
    <ul class="players" ref={list}>
      {game.players.map((p, i) => {
        const name = displayName(p);
        return (
          <li key={p.id}>
            {editing ? (
              <>
                <input
                  aria-label={i === 0 ? "Your name" : "Player name"}
                  autocomplete="off"
                  maxLength={24}
                  placeholder="Name"
                  value={p.name}
                  onFocus={(e) => e.currentTarget.select()}
                  onInput={(e) => {
                    const v = e.currentTarget.value;
                    onPlayer(p.id, () => ({ name: v }));
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
                {i === 0 ? (
                  <span class="note">Your seat</span>
                ) : (
                  <button
                    class="remove"
                    aria-label={`Remove ${name}`}
                    disabled={game.players.length <= 2}
                    onClick={() => onRemove(p)}
                  >
                    Remove
                  </button>
                )}
              </>
            ) : (
              <>
                <div class="who">
                  <strong>{name}</strong>
                  <Chips count={p.buyIns} />
                </div>
                <span class="paid" aria-live="polite">{money(p.buyIns * game.buyInCents)}</span>
                <button
                  class="step"
                  aria-label={`Take back one rebuy from ${name}`}
                  disabled={p.buyIns <= 1}
                  onClick={() => onPlayer(p.id, (x) => ({ buyIns: Math.max(1, x.buyIns - 1) }))}
                >
                  <Icon d="M3 8h10" />
                </button>
                <button
                  class="step add"
                  aria-label={`Add a rebuy for ${name}`}
                  onClick={() => onPlayer(p.id, (x) => ({ buyIns: x.buyIns + 1 }))}
                >
                  <Icon d="M3 8h10M8 3v10" />
                </button>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
    <path d={d} stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
  </svg>
);

const MAX_CHIPS = 6;

/** One chip per buy-in: ivory for the first, red for each rebuy. */
function Chips({ count }: { count: number }) {
  const shown = Math.min(count, MAX_CHIPS);
  return (
    <span class="chips" role="img" aria-label={plural(count, "buy-in")}>
      {Array.from({ length: shown }, (_, i) => <i key={i} class={i === 0 ? "first" : ""} />)}
      {count > shown && <b>+{count - shown}</b>}
    </span>
  );
}

function CashOut({ summary, money, onPlayer, onCopy }: {
  summary: Summary;
  money: (c: number) => string;
  onPlayer: OnPlayer;
  onCopy: () => void;
}) {
  const [you, ...others] = summary.results;
  const debts = others.filter((r) => r.net);
  const yourNet = you?.net ?? null;
  const done = summary.uncounted === 0;

  return (
    <main class="cashout">
      <section>
        <h2>Final chips</h2>
        <ul class="rows">
          {summary.results.map(({ player: p, paidIn, net }) => {
            const name = displayName(p);
            const bad = p.chips.trim() !== "" && net === null;
            return (
              <li key={p.id}>
                <div class="who">
                  <strong>{name}</strong>
                  <span class={bad ? "gives" : "muted"}>{bad ? "Enter a number" : `In for ${money(paidIn)}`}</span>
                </div>
                <input
                  aria-label={`Final chips for ${name}`}
                  inputMode="decimal"
                  enterkeyhint="next"
                  autocomplete="off"
                  placeholder="0"
                  value={p.chips}
                  aria-invalid={bad}
                  onInput={(e) => {
                    const v = e.currentTarget.value;
                    onPlayer(p.id, () => ({ chips: v }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    const next = e.currentTarget.closest("li")?.nextElementSibling?.querySelector("input");
                    if (next) next.focus();
                    else e.currentTarget.blur();
                  }}
                />
              </li>
            );
          })}
        </ul>
        <Balance summary={summary} money={money} />
      </section>

      <section>
        <h2>Settle up</h2>
        {debts.length === 0 && (
          <p class="muted">{done ? "Nobody owes anything." : "Who pays whom appears here as you enter chips."}</p>
        )}
        <ul class="rows">
          {debts.map(({ player: p, net }) => {
            const settled = p.settledNet === net;
            return (
              <li key={p.id}>
                <label class={settled ? "debt settled" : "debt"}>
                  <input
                    type="checkbox"
                    checked={settled}
                    onChange={(e) => {
                      const on = e.currentTarget.checked;
                      onPlayer(p.id, () => ({ settledNet: on ? net : null }));
                    }}
                  />
                  <span class="who">
                    <strong>{displayName(p)}</strong>
                    <span class="muted">{net! > 0 ? "gets from you" : "gives you"}</span>
                  </span>
                  <span class={net! > 0 ? "amount gets" : "amount gives"}>{money(net!)}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {yourNet !== null && (
          <p class="yours">
            {yourNet === 0 ? "You broke even." : `You ${yourNet > 0 ? "won" : "lost"} ${money(yourNet)}.`}
          </p>
        )}
        {done && <button class="plain" onClick={onCopy}>Copy results</button>}
      </section>
    </main>
  );
}

function Balance({ summary, money }: { summary: Summary; money: (c: number) => string }) {
  const { uncounted, difference, counted, pot } = summary;
  let tone = "";
  let text: string;
  if (difference > 0) {
    tone = "off";
    text = `${money(difference)} too much. The chips add up to more than the ${money(pot)} bought in, so recount or look for a missed rebuy.`;
  } else if (uncounted > 0) {
    text = `${money(counted)} of ${money(pot)} counted, ${plural(uncounted, "player")} to go.`;
  } else if (difference < 0) {
    tone = "off";
    text = `${money(difference)} missing. The chips add up to less than the ${money(pot)} bought in, so recount or look for an extra rebuy.`;
  } else {
    tone = "ok";
    text = `The count matches the ${money(pot)} bought in.`;
  }
  return <p class={`balance ${tone}`} role="status">{text}</p>;
}

function resultsText(summary: Summary, money: (c: number) => string): string {
  const first = summary.results[0]!.player;
  const bank = displayName(first) === "You" ? "the bank" : displayName(first);
  const lines = summary.results.map(({ player, paidIn, cashOut, net }, i) => {
    const label = i === 0 && bank === "the bank" ? "Bank" : displayName(player);
    const base = `${label}: in ${money(paidIn)}, out ${money(cashOut ?? 0)}`;
    if (!net) return `${base}, even`;
    if (i === 0) return `${base}, ${net > 0 ? "won" : "lost"} ${money(net)}`;
    return net > 0 ? `${base}, gets ${money(net)} from ${bank}` : `${base}, gives ${money(net)} to ${bank}`;
  });
  return [`Poker results, ${money(summary.pot)} bought in`, ...lines].join("\n");
}

function History({ history, onDelete }: { history: PastGame[]; onDelete: (g: PastGame) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  if (history.length === 0) return <p>Finish a game and its results will be listed here, on this device.</p>;

  // Different currencies can't be added together, so key by both.
  const totals = new Map<string, { name: string; symbol: string; net: number; games: number }>();
  for (const g of history)
    for (const r of g.results) {
      const key = `${g.symbol}|${r.name.toLowerCase()}`;
      const t = totals.get(key) ?? { name: r.name, symbol: g.symbol, net: 0, games: 0 };
      t.net += r.net;
      t.games += 1;
      totals.set(key, t);
    }
  const signed = (net: number, symbol: string) =>
    `${net > 0 ? "+" : net < 0 ? "−" : ""}${formatMoney(net, symbol)}`;
  const tone = (net: number) => (net > 0 ? "gets" : net < 0 ? "gives" : "muted");

  return (
    <>
      <h3>All-time standings</h3>
      <ul class="lines">
        {[...totals.values()].sort((a, b) => b.net - a.net).map((t) => (
          <li key={t.symbol + t.name}>
            <span>{t.name} <small>{plural(t.games, "game")}</small></span>
            <strong class={tone(t.net)}>{signed(t.net, t.symbol)}</strong>
          </li>
        ))}
      </ul>
      {history.map((g) => (
        <details key={g.id}>
          <summary>
            {new Date(g.endedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}, {formatMoney(g.pot, g.symbol)} bought in
          </summary>
          <ul class="lines">
            {[...g.results].sort((a, b) => b.net - a.net).map((r, i) => (
              <li key={i}>
                <span>{r.name}</span>
                <strong class={tone(r.net)}>{signed(r.net, g.symbol)}</strong>
              </li>
            ))}
          </ul>
          <button class="plain" onClick={() => (confirming === g.id ? onDelete(g) : setConfirming(g.id))}>
            {confirming === g.id ? "Delete for good" : "Delete game"}
          </button>
        </details>
      ))}
    </>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div class="dialog-body">
        <div class="dialog-head">
          <h2 id="dialog-title">{title}</h2>
          <button class="plain" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

render(<App />, document.getElementById("app")!);
