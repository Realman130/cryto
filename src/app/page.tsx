"use client";

import { useEffect, useMemo, useState } from "react";

type PositionRow = {
  id: string;
  coin: string;
  buy_price_usdt: number;
  quantity: number;
  created_at: string;
};

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatUsdt(value: number) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  }).format(value);
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value);
}

type MarketData = {
  link_usdt: number;
  usdt_vnd: number;
  fetched_at: string;
};

const POSITIONS_STORAGE_KEY = "link-portfolio-positions-v1";

function generateId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeStoredPositions(input: unknown): PositionRow[] {
  if (!Array.isArray(input)) return [];

  const rows: PositionRow[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    const id = typeof obj.id === "string" ? obj.id : "";
    const coin = typeof obj.coin === "string" ? obj.coin : "";
    const buy_price_usdt = toNumber(obj.buy_price_usdt);
    const quantity = toNumber(obj.quantity);

    if (!id || !coin) continue;
    if (buy_price_usdt <= 0 || quantity <= 0) continue;

    const created_at =
      typeof obj.created_at === "string" && obj.created_at
        ? obj.created_at
        : new Date().toISOString();

    rows.push({ id, coin, buy_price_usdt, quantity, created_at });
  }

  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return rows;
}

function readPositionsFromStorage(): PositionRow[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(POSITIONS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return normalizeStoredPositions(parsed);
  } catch {
    return [];
  }
}

function writePositionsToStorage(positions: PositionRow[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(POSITIONS_STORAGE_KEY, JSON.stringify(positions));
}

export default function HomePage() {
  const [positionsHydrated, setPositionsHydrated] = useState(false);
  const [positionsLoading, setPositionsLoading] = useState(true);
  const [positionsError, setPositionsError] = useState<string | null>(null);
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [draftById, setDraftById] = useState<
    Record<string, { buy_price_usdt: string; quantity: string }>
  >({});

  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [market, setMarket] = useState<MarketData | null>(null);

  const [newCoin, setNewCoin] = useState("LINK");
  const [newBuyPrice, setNewBuyPrice] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [adding, setAdding] = useState(false);

  async function loadMarket() {
    setMarketError(null);
    setMarketLoading(true);
    try {
      const res = await fetch("/api/market", { cache: "no-store" });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Market API lỗi (${res.status}).`);
      }
      const data = (await res.json()) as MarketData;
      if (
        !data ||
        typeof data.link_usdt !== "number" ||
        typeof data.usdt_vnd !== "number" ||
        typeof data.fetched_at !== "string"
      ) {
        throw new Error("Market API trả dữ liệu không hợp lệ.");
      }
      setMarket(data);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Không lấy được giá thị trường.";
      setMarketError(message);
    } finally {
      setMarketLoading(false);
    }
  }

  function loadPositions() {
    setPositionsError(null);
    setPositionsLoading(true);
    try {
      const rows = readPositionsFromStorage();
      setPositions(rows);

      setDraftById((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          if (!next[row.id]) {
            next[row.id] = {
              buy_price_usdt: String(row.buy_price_usdt),
              quantity: String(row.quantity)
            };
          }
        }
        return next;
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Không tải được dữ liệu.";
      setPositionsError(message);
    } finally {
      setPositionsLoading(false);
      setPositionsHydrated(true);
    }
  }

  useEffect(() => {
    loadPositions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!positionsHydrated) return;
    writePositionsToStorage(positions);
  }, [positions, positionsHydrated]);

  useEffect(() => {
    void loadMarket();
    const id = window.setInterval(() => {
      void loadMarket();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = useMemo(() => {
    const supported = positions.filter(
      (p) => p.coin.trim().toUpperCase() === "LINK"
    );
    const unsupportedCount = positions.length - supported.length;

    const initialUsdt = supported.reduce((sum, p) => {
      return sum + p.buy_price_usdt * p.quantity;
    }, 0);

    const currentUsdt =
      market?.link_usdt && supported.length > 0
        ? supported.reduce((sum, p) => {
            return sum + market.link_usdt * p.quantity;
          }, 0)
        : null;

    const pnlUsdt =
      typeof currentUsdt === "number" ? currentUsdt - initialUsdt : null;

    const pnlPct =
      typeof currentUsdt === "number" && initialUsdt > 0
        ? pnlUsdt! / initialUsdt
        : null;

    const usdtVnd = market?.usdt_vnd ?? null;
    const initialVnd = usdtVnd ? initialUsdt * usdtVnd : null;
    const currentVnd =
      usdtVnd && typeof currentUsdt === "number" ? currentUsdt * usdtVnd : null;
    const pnlVnd =
      usdtVnd && typeof pnlUsdt === "number" ? pnlUsdt * usdtVnd : null;

    return {
      initialUsdt,
      currentUsdt,
      pnlUsdt,
      pnlPct,
      initialVnd,
      currentVnd,
      pnlVnd,
      unsupportedCount
    };
  }, [positions, market]);

  async function addPosition(e: React.FormEvent) {
    e.preventDefault();
    setPositionsError(null);
    setAdding(true);
    try {
      const coin = newCoin.trim().toUpperCase();
      const buy_price_usdt = Number(newBuyPrice);
      const quantity = Number(newQuantity);
      if (!coin) throw new Error("Coin không hợp lệ.");
      if (!Number.isFinite(buy_price_usdt) || buy_price_usdt <= 0)
        throw new Error("Giá mua phải > 0.");
      if (!Number.isFinite(quantity) || quantity <= 0)
        throw new Error("Số lượng phải > 0.");

      const id = generateId();
      const created_at = new Date().toISOString();

      setPositions((prev) => [
        { id, coin, buy_price_usdt, quantity, created_at },
        ...prev
      ]);
      setDraftById((prev) => ({
        ...prev,
        [id]: {
          buy_price_usdt: String(buy_price_usdt),
          quantity: String(quantity)
        }
      }));

      setNewCoin("LINK");
      setNewBuyPrice("");
      setNewQuantity("");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Không thêm được vị thế.";
      setPositionsError(message);
    } finally {
      setAdding(false);
    }
  }

  async function savePosition(id: string) {
    setPositionsError(null);
    const draft = draftById[id];
    if (!draft) return;
    try {
      const buy_price_usdt = Number(draft.buy_price_usdt);
      const quantity = Number(draft.quantity);
      if (!Number.isFinite(buy_price_usdt) || buy_price_usdt <= 0)
        throw new Error("Giá mua phải > 0.");
      if (!Number.isFinite(quantity) || quantity <= 0)
        throw new Error("Số lượng phải > 0.");

      setPositions((prev) =>
        prev.map((p) => (p.id === id ? { ...p, buy_price_usdt, quantity } : p))
      );
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Không lưu được cập nhật.";
      setPositionsError(message);
    }
  }

  async function deletePosition(id: string) {
    setPositionsError(null);
    try {
      setPositions((prev) => prev.filter((p) => p.id !== id));
      setDraftById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Không xoá được vị thế.";
      setPositionsError(message);
    }
  }

  function clearAll() {
    if (typeof window === "undefined") return;
    const ok = window.confirm(
      "Xóa toàn bộ dữ liệu danh mục (đang lưu trên trình duyệt) ?"
    );
    if (!ok) return;
    window.localStorage.removeItem(POSITIONS_STORAGE_KEY);
    setPositions([]);
    setDraftById({});
    setPositionsError(null);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Dashboard quản lý tài sản</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-300">
              Guest mode • lưu trên trình duyệt
            </span>
            <button
              onClick={() => void clearAll()}
              className="rounded-md border border-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-600"
            >
              Xóa dữ liệu
            </button>
          </div>
        </div>
        <p className="text-sm text-slate-300">
          Bảng đầu tư: Coin, giá mua, giá hiện tại, số lượng, giá trị ban đầu,
          giá trị hiện tại, lời/lỗ.
        </p>
      </header>

      {positionsError ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/20 p-4 text-sm text-rose-200">
          {positionsError}
        </div>
      ) : null}

      {marketError ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-4 text-sm text-amber-200">
          {marketError}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <div className="text-sm text-slate-300">Tổng LINK</div>
          <div className="mt-2 flex flex-col gap-1">
            <div className="text-xl font-semibold">
              {typeof totals.currentUsdt === "number"
                ? `${formatUsdt(totals.currentUsdt)} USDT`
                : "—"}
            </div>
            <div className="text-sm text-slate-300">
              Vốn: {formatUsdt(totals.initialUsdt)} USDT
            </div>
            <div className="text-sm">
              {typeof totals.pnlUsdt === "number" ? (
                <span
                  className={
                    totals.pnlUsdt >= 0 ? "text-emerald-300" : "text-rose-300"
                  }
                >
                  Lời/Lỗ: {formatUsdt(totals.pnlUsdt)} USDT{" "}
                  {typeof totals.pnlPct === "number"
                    ? `(${(totals.pnlPct * 100).toFixed(2)}%)`
                    : ""}
                </span>
              ) : (
                <span className="text-slate-400">Lời/Lỗ: —</span>
              )}
            </div>
            <div className="text-xs text-slate-400">
              {typeof totals.currentVnd === "number" &&
              typeof totals.pnlVnd === "number" ? (
                <>
                  Giá trị (VND): {formatVnd(totals.currentVnd)} • Lời/Lỗ (VND):{" "}
                  {formatVnd(totals.pnlVnd)}
                </>
              ) : (
                <>Giá trị (VND): —</>
              )}
            </div>
            {totals.unsupportedCount > 0 ? (
              <div className="text-xs text-slate-400">
                {totals.unsupportedCount} coin chưa hỗ trợ giá (tổng chỉ tính
                LINK).
              </div>
            ) : null}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <div className="text-sm text-slate-300">Giá LINK / USDT</div>
          <div className="mt-2 text-xl font-semibold">
            {market ? `1 LINK = ${formatUsdt(market.link_usdt)} USDT` : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {market
              ? `Cập nhật: ${new Date(market.fetched_at).toLocaleString("vi-VN")}`
              : marketLoading
                ? "Đang tải..."
                : "Chưa có dữ liệu"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
          <div className="text-sm text-slate-300">Tỷ giá USDT (VND)</div>
          <div className="mt-2 text-xl font-semibold">
            {market ? `1 USDT = ${formatVnd(market.usdt_vnd)}` : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {market
              ? `Cập nhật: ${new Date(market.fetched_at).toLocaleString("vi-VN")}`
              : marketLoading
                ? "Đang tải..."
                : "Chưa có dữ liệu"}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Thêm vị thế</h2>
          <button
            onClick={loadPositions}
            className="rounded-md border border-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-600 disabled:opacity-60"
            disabled={positionsLoading}
          >
            {positionsLoading ? "Đang tải..." : "Tải lại"}
          </button>
        </div>
        <form onSubmit={addPosition} className="grid gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-300">Coin</span>
            <input
              value={newCoin}
              onChange={(e) => setNewCoin(e.target.value)}
              className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 outline-none focus:border-slate-600"
              placeholder="LINK"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-300">Giá mua (USDT)</span>
            <input
              value={newBuyPrice}
              onChange={(e) => setNewBuyPrice(e.target.value)}
              className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 outline-none focus:border-slate-600"
              inputMode="decimal"
              placeholder="14.25"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-300">Số lượng</span>
            <input
              value={newQuantity}
              onChange={(e) => setNewQuantity(e.target.value)}
              className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 outline-none focus:border-slate-600"
              inputMode="decimal"
              placeholder="100"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={adding}
              className="w-full rounded-md bg-sky-500 px-4 py-2 font-medium text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {adding ? "Đang thêm..." : "Thêm"}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/40">
        <div className="border-b border-slate-800 px-4 py-3">
          <h2 className="text-base font-semibold">Danh mục đầu tư</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[960px] w-full text-sm">
            <thead className="bg-slate-950/40 text-slate-300">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Coin</th>
                <th className="px-4 py-3 text-right font-medium">
                  Giá mua (USDT)
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Giá hiện tại (USDT)
                </th>
                <th className="px-4 py-3 text-right font-medium">Số lượng</th>
                <th className="px-4 py-3 text-right font-medium">
                  Vốn ban đầu (USDT)
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Giá trị hiện tại (USDT)
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Lời/Lỗ (USDT)
                </th>
                <th className="px-4 py-3 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {positions.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    Chưa có vị thế nào. Hãy thêm LINK để bắt đầu.
                  </td>
                </tr>
              ) : (
                positions.map((p) => {
                  const coin = p.coin.trim().toUpperCase();
                  const draft = draftById[p.id] ?? {
                    buy_price_usdt: String(p.buy_price_usdt),
                    quantity: String(p.quantity)
                  };
                  const buy = Number(draft.buy_price_usdt) || 0;
                  const qty = Number(draft.quantity) || 0;
                  const initialValue = buy * qty;

                  const currentPrice =
                    coin === "LINK" ? market?.link_usdt ?? null : null;
                  const currentValue =
                    typeof currentPrice === "number" ? currentPrice * qty : null;
                  const pnl =
                    typeof currentValue === "number"
                      ? currentValue - initialValue
                      : null;
                  const pnlPct =
                    typeof pnl === "number" && initialValue > 0
                      ? pnl / initialValue
                      : null;
                  const usdtVnd = market?.usdt_vnd ?? null;
                  const initialVnd = usdtVnd ? initialValue * usdtVnd : null;
                  const currentVnd =
                    usdtVnd && typeof currentValue === "number"
                      ? currentValue * usdtVnd
                      : null;
                  const pnlVnd =
                    usdtVnd && typeof pnl === "number" ? pnl * usdtVnd : null;

                  return (
                    <tr key={p.id} className="hover:bg-slate-950/30">
                      <td className="px-4 py-3 font-medium">{p.coin}</td>
                      <td className="px-4 py-3 text-right">
                        <input
                          value={draft.buy_price_usdt}
                          onChange={(e) =>
                            setDraftById((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, buy_price_usdt: e.target.value }
                            }))
                          }
                          className="w-32 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-right outline-none focus:border-slate-600"
                          inputMode="decimal"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {typeof currentPrice === "number" ? (
                          formatUsdt(currentPrice)
                        ) : (
                          <span className="text-slate-400">
                            {coin === "LINK" ? "—" : "Chưa hỗ trợ"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          value={draft.quantity}
                          onChange={(e) =>
                            setDraftById((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, quantity: e.target.value }
                            }))
                          }
                          className="w-32 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-right outline-none focus:border-slate-600"
                          inputMode="decimal"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-col items-end">
                          <div>{formatUsdt(initialValue)}</div>
                          {typeof initialVnd === "number" ? (
                            <div className="text-xs text-slate-400">
                              {formatVnd(initialVnd)}
                            </div>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {typeof currentValue === "number" ? (
                          <div className="flex flex-col items-end">
                            <div>{formatUsdt(currentValue)}</div>
                            {typeof currentVnd === "number" ? (
                              <div className="text-xs text-slate-400">
                                {formatVnd(currentVnd)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {typeof pnl === "number" ? (
                          <div className="flex flex-col items-end">
                            <div
                              className={
                                pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                              }
                            >
                              {formatUsdt(pnl)}
                              {typeof pnlPct === "number"
                                ? ` (${(pnlPct * 100).toFixed(2)}%)`
                                : ""}
                            </div>
                            {typeof pnlVnd === "number" ? (
                              <div className="text-xs text-slate-400">
                                {formatVnd(pnlVnd)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => void savePosition(p.id)}
                            className="rounded-md border border-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:border-slate-600"
                          >
                            Lưu
                          </button>
                          <button
                            onClick={() => void deletePosition(p.id)}
                            className="rounded-md border border-rose-500/40 px-3 py-1.5 text-xs text-rose-200 hover:border-rose-400/60"
                          >
                            Xoá
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
