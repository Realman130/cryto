"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { 
  Wallet, RefreshCw, Download, Upload, Trash2, 
  TrendingUp, TrendingDown, Plus, Save, Layers, DollarSign, Globe, Zap 
} from "lucide-react";

// --- TYPES & UTILS ---

type PositionRow = { id: string; coin: string; buy_price_usdt: number; quantity: number; created_at: string; };

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatUsdt(value: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value);
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

type MarketDataResponse = { prices: Record<string, number>; fetched_at: string; };

const POSITIONS_STORAGE_KEY = "crypto-portfolio-v3";
const MARKET_REFRESH_MS = 60 * 1000; 

function generateId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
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
    if (!id || !coin || buy_price_usdt <= 0 || quantity <= 0) continue;
    rows.push({ id, coin, buy_price_usdt, quantity, created_at: (typeof obj.created_at === "string" && obj.created_at) ? obj.created_at : new Date().toISOString() });
  }
  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return rows;
}

function readPositionsFromStorage(): PositionRow[] {
  if (typeof window === "undefined") return [];
  try { return normalizeStoredPositions(JSON.parse(window.localStorage.getItem(POSITIONS_STORAGE_KEY) || "[]")); } catch { return []; }
}

function writePositionsToStorage(positions: PositionRow[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(POSITIONS_STORAGE_KEY, JSON.stringify(positions));
}

// --- MAIN COMPONENT ---

export default function HomePage() {
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const positionsRef = useRef<PositionRow[]>([]);
  const [draftById, setDraftById] = useState<Record<string, { buy_price_usdt: string; quantity: string }>>({});
  const [marketLoading, setMarketLoading] = useState(false);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const [nextMarketAt, setNextMarketAt] = useState<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [newCoin, setNewCoin] = useState("LINK");
  const [newBuyPrice, setNewBuyPrice] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [adding, setAdding] = useState(false);
  const [positionsError, setPositionsError] = useState<string | null>(null);

  useEffect(() => { positionsRef.current = positions; }, [positions]);

  useEffect(() => {
    const rows = readPositionsFromStorage();
    setPositions(rows);
    setDraftById(() => { const n:any={}; rows.forEach(r=>n[r.id]={buy_price_usdt:String(r.buy_price_usdt),quantity:String(r.quantity)}); return n; });
  }, []);

  useEffect(() => { if (positions.length > 0) writePositionsToStorage(positions); }, [positions]);

  async function loadMarket() {
    setMarketLoading(true); setNextMarketAt(Date.now() + MARKET_REFRESH_MS);
    try {
      const uniqueCoins = Array.from(new Set(positionsRef.current.map(p => p.coin.trim().toUpperCase())));
      if (uniqueCoins.length === 0 && !uniqueCoins.includes("LINK")) uniqueCoins.push("LINK");
      const params = new URLSearchParams(); params.set("symbols", uniqueCoins.join(","));
      const res = await fetch(`/api/market?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("API Error");
      const data = (await res.json()) as MarketDataResponse;
      setPrices(data.prices);
    } catch (e) { console.error(e); } finally { setMarketLoading(false); }
  }

  useEffect(() => {
    const t = setTimeout(() => void loadMarket(), 500); 
    const i = setInterval(() => void loadMarket(), MARKET_REFRESH_MS);
    return () => { clearTimeout(t); clearInterval(i); };
  }, []);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);

  const totals = useMemo(() => {
    let initialUsdt = 0, currentUsdt = 0;
    for (const p of positions) {
        const price = prices[p.coin.trim().toUpperCase()] || 0;
        initialUsdt += p.buy_price_usdt * p.quantity;
        if (price > 0) currentUsdt += price * p.quantity;
    }
    const pnlUsdt = currentUsdt - initialUsdt;
    const pnlPct = initialUsdt > 0 ? pnlUsdt / initialUsdt : 0;
    const usdtVnd = prices["USDT_VND"] || 0;
    const currentVnd = usdtVnd ? currentUsdt * usdtVnd : 0;
    const pnlVnd = usdtVnd ? pnlUsdt * usdtVnd : 0;
    return { initialUsdt, currentUsdt, pnlUsdt, pnlPct, currentVnd, pnlVnd };
  }, [positions, prices]);

  const refreshIn = useMemo(() => {
    if (!nextMarketAt) return null;
    const remainingMs = Math.max(0, nextMarketAt - now);
    return `${Math.floor(remainingMs / 60000).toString().padStart(2,"0")}:${Math.floor((remainingMs % 60000) / 1000).toString().padStart(2,"0")}`;
  }, [nextMarketAt, now]);

  async function addPosition(e: React.FormEvent) {
    e.preventDefault(); setPositionsError(null); setAdding(true);
    try {
      const coin = newCoin.trim().toUpperCase(); const buy = Number(newBuyPrice); const qty = Number(newQuantity);
      if (!coin || buy <= 0 || qty <= 0) throw new Error("Dữ liệu sai");
      const id = generateId();
      const newPos = { id, coin, buy_price_usdt: buy, quantity: qty, created_at: new Date().toISOString() };
      setPositions(prev => [newPos, ...prev]);
      setDraftById(prev => ({ ...prev, [id]: { buy_price_usdt: String(buy), quantity: String(qty) } }));
      setNewCoin(""); setNewBuyPrice(""); setNewQuantity("");
      setTimeout(() => void loadMarket(), 500);
    } catch { setPositionsError("Lỗi nhập."); } finally { setAdding(false); }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(positions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `portfolio.json`; a.click(); URL.revokeObjectURL(url);
  }

  async function importJsonFile(file: File) {
    try {
      const rows = normalizeStoredPositions(JSON.parse(await file.text()));
      setPositions(rows);
      setDraftById(() => { const n:any={}; rows.forEach(r=>n[r.id]={buy_price_usdt:String(r.buy_price_usdt),quantity:String(r.quantity)}); return n; });
      setTimeout(() => void loadMarket(), 500);
    } catch {}
  }

  async function savePosition(id: string) {
    const d = draftById[id]; if(!d) return;
    setPositions(prev => prev.map(p => p.id === id ? { ...p, buy_price_usdt: Number(d.buy_price_usdt), quantity: Number(d.quantity) } : p));
  }

  const PnlBadge = ({ val, pct }: { val: number, pct: number }) => {
    const isProfit = val >= 0;
    return (
      <div className={`flex items-baseline gap-2 ${isProfit ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
        <span className="text-2xl font-bold tracking-tight font-mono">{isProfit ? "+" : ""}{formatUsdt(val)} <span className="text-xs text-slate-500 font-sans">USDT</span></span>
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold bg-opacity-10 ${isProfit ? "bg-[#0ecb81]" : "bg-[#f6465d]"}`}>{isProfit ? "+" : ""}{(pct * 100).toFixed(2)}%</span>
      </div>
    );
  };

  const INPUT_STYLE = "w-full bg-[#2b3139] border border-transparent rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#fcd535] focus:ring-1 focus:ring-[#fcd535] transition-all";
  const ICON_BTN_STYLE = "p-2 hover:bg-slate-700 rounded text-slate-400 hover:text-white transition";
  const CARD_STYLE = "bg-[#1e2329] border border-slate-800 rounded-xl p-5 shadow-sm min-h-[140px] flex flex-col justify-between";

  return (
    <div className="min-h-screen bg-[#0b0e11] text-slate-200 font-sans selection:bg-[#fcd535]/30">
        <header className="border-b border-slate-800 bg-[#181a20]">
            <div className="max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between">
                <div className="flex items-center gap-2">
                     <div className="w-8 h-8 rounded-full bg-[#fcd535] flex items-center justify-center text-black font-bold text-lg">A</div>
                     <h1 className="text-xl font-bold text-white tracking-tight">Assets</h1>
                </div>
                <div className="flex items-center gap-3">
                     <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mr-4 border-r border-slate-700 pr-6 h-8">
                        <RefreshCw size={14} className={marketLoading ? "animate-spin text-[#fcd535]" : ""} />
                        <span className="font-mono">{refreshIn ?? "--:--"}</span>
                     </div>
                    <button onClick={() => void loadMarket()} className={`${ICON_BTN_STYLE} lg:hidden`}><RefreshCw size={18} /></button>
                    <button onClick={() => importInputRef.current?.click()} className={ICON_BTN_STYLE} title="Nhập JSON"><Upload size={18} /></button>
                    <button onClick={exportJson} className={ICON_BTN_STYLE} title="Xuất JSON"><Download size={18} /></button>
                    <button onClick={() => confirm("Xóa hết?") && (localStorage.removeItem(POSITIONS_STORAGE_KEY), setPositions([]))} className={`${ICON_BTN_STYLE} hover:text-[#f6465d]`} title="Xoá tất cả"><Trash2 size={18} /></button>
                    <input ref={importInputRef} type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && importJsonFile(e.target.files[0])} />
                </div>
            </div>
        </header>

        <main className="max-w-[1600px] mx-auto px-4 py-6">
            {/* GRID 5 CỘT CHO CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                
                {/* 1. TỶ GIÁ USDT - NỔI BẬT */}
                <div className={`${CARD_STYLE} bg-gradient-to-br from-[#1e2329] to-[#2b3139] border-[#fcd535]/20`}>
                    <div className="text-xs text-[#fcd535] mb-1 flex justify-between uppercase font-bold tracking-wider">
                        Tỷ giá USDT <Zap size={16} fill="currentColor" />
                    </div>
                    <div>
                        <div className="text-3xl font-bold text-white font-mono tracking-tight">
                            {prices["USDT_VND"] ? formatVnd(prices["USDT_VND"]).replace("₫", "") : "---"}
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-1">VND / 1 USDT</div>
                    </div>
                </div>

                <div className={CARD_STYLE}>
                    <div className="text-xs text-slate-400 mb-1 flex justify-between uppercase font-semibold">Tổng tài sản (USDT) <Wallet size={16} /></div>
                    <div>
                        <div className="text-2xl font-bold text-white font-mono">{formatUsdt(totals.currentUsdt)}</div>
                        <div className="text-xs text-slate-500 mt-1 font-mono">≈ {formatVnd(totals.currentVnd)}</div>
                    </div>
                </div>

                <div className={CARD_STYLE}>
                    <div className="text-xs text-slate-400 mb-1 flex justify-between uppercase font-semibold">Lời / Lỗ ròng {totals.pnlUsdt >= 0 ? <TrendingUp size={16} className="text-[#0ecb81]" /> : <TrendingDown size={16} className="text-[#f6465d]" />}</div>
                    <div>
                        <PnlBadge val={totals.pnlUsdt} pct={totals.pnlPct} />
                        <div className="text-xs text-slate-500 mt-1 font-mono">≈ {formatVnd(totals.pnlVnd)}</div>
                    </div>
                </div>

                 <div className={CARD_STYLE}>
                     <div className="text-xs text-slate-400 mb-1 flex justify-between uppercase font-semibold">Vốn Gốc <Layers size={16} /></div>
                     <div className="text-2xl font-bold text-white font-mono">{formatUsdt(totals.initialUsdt)}</div>
                </div>

                <div className={CARD_STYLE}>
                     <div className="text-xs text-slate-400 mb-1 flex justify-between uppercase font-semibold">Danh mục <DollarSign size={16} /></div>
                     <div className="text-2xl font-bold text-white font-mono">{positions.length} <span className="text-sm font-sans text-slate-500">Vị thế</span></div>
                </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-3">
                    <div className="bg-[#1e2329] border border-slate-800 rounded-xl p-5 sticky top-6">
                        <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2"><Plus size={18} className="text-[#fcd535]" /> Thêm vị thế</h2>
                        <form onSubmit={addPosition} className="flex flex-col gap-3">
                            <div><label className="text-[10px] font-semibold text-slate-400 uppercase">Coin</label><input value={newCoin} onChange={(e) => setNewCoin(e.target.value)} className={`${INPUT_STYLE} uppercase`} placeholder="VD: GRT" /></div>
                            <div><label className="text-[10px] font-semibold text-slate-400 uppercase">Giá Mua</label><input value={newBuyPrice} onChange={(e) => setNewBuyPrice(e.target.value)} className={`${INPUT_STYLE} font-mono`} placeholder="0.00" inputMode="decimal" /></div>
                            <div><label className="text-[10px] font-semibold text-slate-400 uppercase">Số Lượng</label><input value={newQuantity} onChange={(e) => setNewQuantity(e.target.value)} className={`${INPUT_STYLE} font-mono`} placeholder="0" inputMode="decimal" /></div>
                            <button type="submit" disabled={adding} className="mt-2 w-full py-2.5 rounded-lg bg-[#fcd535] text-[#1e2329] text-sm font-bold hover:bg-[#ffe252] transition-colors disabled:opacity-50">{adding ? "..." : "Thêm"}</button>
                        </form>
                        {positionsError && <div className="mt-3 text-xs text-[#f6465d] text-center">{positionsError}</div>}
                    </div>
                </div>
                <div className="lg:col-span-9">
                    <div className="bg-[#1e2329] border border-slate-800 rounded-xl overflow-hidden min-h-[500px]">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-[#0b0e11] text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                                    <tr>
                                        <th className="px-4 py-3">Coin</th>
                                        <th className="px-4 py-3 text-right">Giá Mua</th>
                                        <th className="px-4 py-3 text-right text-[#fcd535]">Thị Trường</th>
                                        <th className="px-4 py-3 text-right">Số Lượng</th>
                                        <th className="px-4 py-3 text-right">Tổng Giá Trị</th>
                                        <th className="px-4 py-3 text-right">PNL</th>
                                        <th className="px-4 py-3 w-16"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/50">
                                    {positions.length === 0 ? ( <tr><td colSpan={7} className="px-6 py-20 text-center text-slate-500">Chưa có dữ liệu.</td></tr> ) : (
                                        positions.map((p) => {
                                            const coin = p.coin.trim().toUpperCase();
                                            const draft = draftById[p.id] ?? { buy_price_usdt: String(p.buy_price_usdt), quantity: String(p.quantity) };
                                            const buy = Number(draft.buy_price_usdt) || 0;
                                            const qty = Number(draft.quantity) || 0;
                                            const price = prices[coin] ?? 0;
                                            const val = price * qty;
                                            const pnl = price > 0 ? val - (buy * qty) : 0;
                                            return (
                                                <tr key={p.id} className="group hover:bg-[#2b3139] transition-colors">
                                                    <td className="px-4 py-3"><div className="font-bold text-white text-base">{coin}</div><div className="text-[10px] text-slate-500 font-mono">{new Date(p.created_at).toLocaleDateString("vi-VN")}</div></td>
                                                    <td className="px-4 py-3 text-right"><input className="w-20 bg-transparent text-right text-slate-300 focus:text-white focus:bg-[#0b0e11] rounded px-1 py-0.5 outline-none focus:ring-1 focus:ring-[#fcd535] font-mono transition-all" value={draft.buy_price_usdt} onChange={(e) => setDraftById(prev => ({...prev, [p.id]: {...draft, buy_price_usdt: e.target.value}}))} /></td>
                                                    <td className="px-4 py-3 text-right font-mono font-medium text-[#fcd535]">{price > 0 ? formatUsdt(price) : "—"}</td>
                                                    <td className="px-4 py-3 text-right"><input className="w-20 bg-transparent text-right text-slate-300 focus:text-white focus:bg-[#0b0e11] rounded px-1 py-0.5 outline-none focus:ring-1 focus:ring-[#fcd535] font-mono transition-all" value={draft.quantity} onChange={(e) => setDraftById(prev => ({...prev, [p.id]: {...draft, quantity: e.target.value}}))} /></td>
                                                    <td className="px-4 py-3 text-right font-mono text-white">{price > 0 ? formatUsdt(val) : "—"}</td>
                                                    <td className="px-4 py-3 text-right font-mono font-bold">{price > 0 ? (<span className={pnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}>{pnl >= 0 ? "+" : ""}{formatUsdt(pnl)}</span>) : "—"}</td>
                                                    <td className="px-4 py-3 text-right"><div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><button onClick={() => savePosition(p.id)} className="p-1.5 rounded transition text-[#fcd535] hover:bg-[#fcd535]/10"><Save size={14}/></button><button onClick={() => confirm("Xóa?") && setPositions(pr=>pr.filter(x=>x.id!==p.id))} className="p-1.5 rounded transition text-[#f6465d] hover:bg-[#f6465d]/10"><Trash2 size={14}/></button></div></td>
                                                </tr>
                                            )
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    </div>
  );
}