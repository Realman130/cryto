import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SYMBOL_MAP: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", BNB: "binancecoin", SOL: "solana",
  XRP: "ripple", ADA: "cardano", AVAX: "avalanche-2", DOGE: "dogecoin",
  TRX: "tron", DOT: "polkadot", LINK: "chainlink", MATIC: "matic-network",
  WBTC: "wrapped-bitcoin", UNI: "uniswap", LTC: "litecoin", BCH: "bitcoin-cash",
  ATOM: "cosmos", GRT: "the-graph", FIL: "filecoin", APT: "aptos",
  NEAR: "near", ARB: "arbitrum", OP: "optimism", LDO: "lido-dao",
  HBAR: "hedera-hashgraph", VET: "vechain", QNT: "quant-network",
  CRO: "crypto-com-chain", AAVE: "aave", ALGO: "algorand", FTM: "fantom",
  SAND: "the-sandbox", MANA: "decentraland", AXS: "axie-infinity",
  EOS: "eos", THETA: "theta-token", XTZ: "tezos", IMX: "immutable-x",
  EGLD: "elrond-erd-2", FLOW: "flow", XLM: "stellar", USDT: "tether",
  SUI: "sui", PEPE: "pepe", RENDER: "render-token", INJ: "injective-protocol"
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get("symbols") || "LINK";
    
    // Luôn thêm USDT vào danh sách cần lấy giá
    const symbols = Array.from(new Set(symbolsParam.split(",").map(s => s.trim().toUpperCase())));
    if (!symbols.includes("USDT")) symbols.push("USDT");

    const ids = symbols.map((s) => SYMBOL_MAP[s] || s.toLowerCase()).join(",");

    const url = new URL("https://api.coingecko.com/api/v3/simple/price");
    url.searchParams.set("ids", ids);
    url.searchParams.set("vs_currencies", "usd,vnd");

    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: { accept: "application/json" }
    });

    if (!res.ok) throw new Error(`CoinGecko error ${res.status}`);
    const data = await res.json();

    const result: Record<string, number> = {};
    const usdtId = SYMBOL_MAP["USDT"];
    
    // 1. Lấy tỷ giá VND của USDT
    if (data[usdtId]?.vnd) result["USDT_VND"] = data[usdtId].vnd;

    // 2. Lấy giá USD của các coin khác
    symbols.forEach(sym => {
        const id = SYMBOL_MAP[sym] || sym.toLowerCase();
        if (data[id]?.usd) result[sym] = data[id].usd;
    });

    return NextResponse.json(
      { prices: result, fetched_at: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30" } }
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}