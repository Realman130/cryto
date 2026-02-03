import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type CoinGeckoSimplePriceResponse = {
  chainlink?: { usd?: number };
  tether?: { vnd?: number };
};

export async function GET() {
  try {
    const url = new URL("https://api.coingecko.com/api/v3/simple/price");
    url.searchParams.set("ids", "chainlink,tether");
    url.searchParams.set("vs_currencies", "usd,vnd");

    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: {
        accept: "application/json",
        "user-agent": "link-asset-dashboard/0.1"
      }
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `CoinGecko error ${res.status}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as CoinGeckoSimplePriceResponse;
    const linkUsd = data?.chainlink?.usd;
    const usdtVnd = data?.tether?.vnd;

    if (typeof linkUsd !== "number" || typeof usdtVnd !== "number") {
      return NextResponse.json(
        { error: "Invalid response from CoinGecko" },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        link_usdt: linkUsd,
        usdt_vnd: usdtVnd,
        fetched_at: new Date().toISOString()
      },
      {
        headers: {
          "Cache-Control": "s-maxage=300, stale-while-revalidate=300"
        }
      }
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
