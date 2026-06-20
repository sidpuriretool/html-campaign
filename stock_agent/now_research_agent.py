#!/usr/bin/env python3
"""
$NOW (ServiceNow) Morning Stock Research Agent

Runs an agentic loop using Claude to research ServiceNow stock every morning,
pulling live price data, news sentiment, and analyst ratings before issuing
a BUY recommendation brief.

Required env vars:
  ANTHROPIC_API_KEY     — Claude API key
  SLACK_WEBHOOK_URL     — (optional) Slack incoming webhook URL
"""

import json
import os
import sys
import traceback
from datetime import date, datetime
from typing import Any

import anthropic
import feedparser
import requests
import yfinance as yf

# ---------------------------------------------------------------------------
# Tool implementations
# ---------------------------------------------------------------------------

def get_stock_data(ticker: str) -> dict[str, Any]:
    """Fetch fundamentals, price history, and consensus targets via yfinance."""
    stock = yf.Ticker(ticker)
    info = stock.info
    hist = stock.history(period="1mo")

    one_month_return = None
    if len(hist) >= 2:
        one_month_return = round(
            ((hist["Close"].iloc[-1] / hist["Close"].iloc[0]) - 1) * 100, 2
        )

    one_week_hist = stock.history(period="5d")
    one_week_return = None
    if len(one_week_hist) >= 2:
        one_week_return = round(
            ((one_week_hist["Close"].iloc[-1] / one_week_hist["Close"].iloc[0]) - 1) * 100, 2
        )

    return {
        "ticker": ticker,
        "company_name": info.get("longName"),
        "sector": info.get("sector"),
        "industry": info.get("industry"),
        "current_price": info.get("currentPrice") or info.get("regularMarketPrice"),
        "previous_close": info.get("previousClose"),
        "day_open": info.get("open"),
        "day_high": info.get("dayHigh"),
        "day_low": info.get("dayLow"),
        "52_week_high": info.get("fiftyTwoWeekHigh"),
        "52_week_low": info.get("fiftyTwoWeekLow"),
        "volume": info.get("volume"),
        "avg_volume_10d": info.get("averageVolume10days"),
        "market_cap": info.get("marketCap"),
        "enterprise_value": info.get("enterpriseValue"),
        "pe_ratio_trailing": info.get("trailingPE"),
        "pe_ratio_forward": info.get("forwardPE"),
        "peg_ratio": info.get("pegRatio"),
        "price_to_sales": info.get("priceToSalesTrailing12Months"),
        "price_to_book": info.get("priceToBook"),
        "eps_trailing": info.get("trailingEps"),
        "eps_forward": info.get("forwardEps"),
        "revenue_growth_yoy": info.get("revenueGrowth"),
        "earnings_growth_yoy": info.get("earningsGrowth"),
        "gross_margins": info.get("grossMargins"),
        "operating_margins": info.get("operatingMargins"),
        "profit_margins": info.get("profitMargins"),
        "free_cash_flow": info.get("freeCashflow"),
        "total_cash": info.get("totalCash"),
        "total_debt": info.get("totalDebt"),
        "debt_to_equity": info.get("debtToEquity"),
        "return_on_equity": info.get("returnOnEquity"),
        "analyst_recommendation": info.get("recommendationKey"),
        "analyst_recommendation_mean": info.get("recommendationMean"),  # 1=Strong Buy, 5=Sell
        "analyst_count": info.get("numberOfAnalystOpinions"),
        "target_price_mean": info.get("targetMeanPrice"),
        "target_price_high": info.get("targetHighPrice"),
        "target_price_low": info.get("targetLowPrice"),
        "1_week_return_pct": one_week_return,
        "1_month_return_pct": one_month_return,
        "beta": info.get("beta"),
        "short_percent_float": info.get("shortPercentOfFloat"),
        "business_summary": (info.get("longBusinessSummary") or "")[:600],
    }


def search_news(query: str) -> list[dict[str, str]]:
    """Search Google News RSS + Yahoo Finance RSS for recent articles."""
    results: list[dict[str, str]] = []

    # Google News RSS
    try:
        encoded = requests.utils.quote(query)
        url = f"https://news.google.com/rss/search?q={encoded}&hl=en-US&gl=US&ceid=US:en"
        feed = feedparser.parse(url)
        for entry in feed.entries[:8]:
            results.append({
                "title": entry.get("title", ""),
                "link": entry.get("link", ""),
                "published": entry.get("published", ""),
                "summary": (entry.get("summary") or "")[:400],
                "source": "Google News",
            })
    except Exception as exc:
        results.append({"error": f"Google News fetch failed: {exc}"})

    # Yahoo Finance $NOW news feed
    try:
        yf_url = "https://feeds.finance.yahoo.com/rss/2.0/headline?s=NOW&region=US&lang=en-US"
        yf_feed = feedparser.parse(yf_url)
        for entry in yf_feed.entries[:6]:
            results.append({
                "title": entry.get("title", ""),
                "link": entry.get("link", ""),
                "published": entry.get("published", ""),
                "summary": (entry.get("summary") or "")[:400],
                "source": "Yahoo Finance",
            })
    except Exception as exc:
        results.append({"error": f"Yahoo Finance feed failed: {exc}"})

    return results[:15]


def get_analyst_ratings(ticker: str) -> dict[str, Any]:
    """Fetch recent analyst upgrade/downgrade history via yfinance."""
    stock = yf.Ticker(ticker)
    ratings: list[dict] = []
    try:
        ud = stock.upgrades_downgrades
        if ud is not None and not ud.empty:
            recent = ud.head(10).reset_index()
            for _, row in recent.iterrows():
                ratings.append({
                    "date": str(row.get("GradeDate", "")),
                    "firm": row.get("Firm", ""),
                    "from_grade": row.get("FromGrade", ""),
                    "to_grade": row.get("ToGrade", ""),
                    "action": row.get("Action", ""),
                })
    except Exception as exc:
        ratings = [{"error": str(exc)}]

    info = stock.info
    return {
        "ticker": ticker,
        "recent_analyst_actions": ratings,
        "consensus": info.get("recommendationKey"),
        "mean_score": info.get("recommendationMean"),
        "analyst_count": info.get("numberOfAnalystOpinions"),
        "price_target_mean": info.get("targetMeanPrice"),
        "price_target_high": info.get("targetHighPrice"),
        "price_target_low": info.get("targetLowPrice"),
    }


# ---------------------------------------------------------------------------
# Tool dispatch table
# ---------------------------------------------------------------------------

TOOLS = [
    {
        "name": "get_stock_data",
        "description": (
            "Get comprehensive stock data for a ticker: current price, 52-week range, "
            "volume, valuation multiples (P/E, P/S, PEG), growth metrics, margins, "
            "cash flow, debt, and analyst consensus price targets."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Ticker symbol, e.g. NOW",
                }
            },
            "required": ["ticker"],
        },
    },
    {
        "name": "search_news",
        "description": (
            "Search Google News and Yahoo Finance RSS for recent articles matching a query. "
            "Returns titles, summaries, publication dates, and source links."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "News search query, e.g. 'ServiceNow AI platform earnings 2025'",
                }
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_analyst_ratings",
        "description": (
            "Fetch the last 10 analyst upgrade/downgrade actions for a stock, "
            "along with the current consensus rating and price targets."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Ticker symbol, e.g. NOW",
                }
            },
            "required": ["ticker"],
        },
    },
]

TOOL_FN_MAP = {
    "get_stock_data": get_stock_data,
    "search_news": search_news,
    "get_analyst_ratings": get_analyst_ratings,
}


# ---------------------------------------------------------------------------
# Agentic loop
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are an elite equity research analyst specializing in enterprise software stocks.
Your job is to produce a sharp, data-driven morning brief on $NOW (ServiceNow) every trading day.

Tone: confident, direct, institutional. No filler. Every sentence must add information value.
Always conclude with an explicit BUY rating, a 12-month price target, and a 1-line thesis.
"""

def run_agent(today_str: str) -> str:
    client = anthropic.Anthropic()

    user_prompt = f"""\
Today is {today_str}. Please research $NOW (ServiceNow) for this morning's brief.

Steps:
1. Call get_stock_data("NOW") for current price, valuation, and fundamentals.
2. Call get_analyst_ratings("NOW") for the latest Wall Street actions.
3. Call search_news with at least THREE distinct queries to capture:
   - Breaking news: "ServiceNow NOW stock {today_str}"
   - AI/product: "ServiceNow AI platform agentic 2025"
   - Macro/sector: "enterprise software SaaS market 2025"
4. Synthesize everything into a morning brief with these sections:
   - **Price Snapshot** — current price, daily move, vs. 52-week range
   - **Key Metrics** — forward P/E, revenue growth, margins, FCF
   - **News & Catalysts** — top 4 headlines with 1-sentence impact analysis each
   - **Analyst Pulse** — recent upgrades/downgrades, consensus, mean price target
   - **Sentiment & Technicals** — short interest, beta, momentum (1w/1m returns)
   - **Investment Thesis** — why BUY $NOW today (3-5 bullet points)
   - **Verdict** — BUY | 12-month price target: $XXX | One-line thesis

Format as clean Markdown.
"""

    messages: list[dict] = [{"role": "user", "content": user_prompt}]

    while True:
        response = client.messages.create(
            model="claude-opus-4-8",
            max_tokens=4096,
            system=SYSTEM_PROMPT,
            tools=TOOLS,
            messages=messages,
        )

        messages.append({"role": "assistant", "content": response.content})

        if response.stop_reason == "end_turn":
            for block in response.content:
                if hasattr(block, "text"):
                    return block.text
            return "Agent produced no text output."

        if response.stop_reason == "tool_use":
            tool_results = []
            for block in response.content:
                if block.type == "tool_use":
                    fn = TOOL_FN_MAP.get(block.name)
                    if fn:
                        try:
                            result = fn(**block.input)
                        except Exception as exc:
                            result = {"error": str(exc), "traceback": traceback.format_exc()}
                    else:
                        result = {"error": f"Unknown tool: {block.name}"}

                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": json.dumps(result, default=str),
                    })

            messages.append({"role": "user", "content": tool_results})
        else:
            # Unexpected stop reason — return whatever text we have
            for block in response.content:
                if hasattr(block, "text"):
                    return block.text
            return f"Agent stopped unexpectedly: stop_reason={response.stop_reason}"


# ---------------------------------------------------------------------------
# Slack delivery
# ---------------------------------------------------------------------------

def send_to_slack(report: str, webhook_url: str, today_str: str) -> bool:
    """Post the report to a Slack channel via incoming webhook."""
    header = f":chart_with_upwards_trend:  *$NOW Morning Brief — {today_str}*"

    # Slack section blocks cap at ~3000 chars; split if needed
    chunks: list[str] = []
    remaining = report
    while remaining:
        chunks.append(remaining[:2900])
        remaining = remaining[2900:]

    blocks: list[dict] = [
        {"type": "header", "text": {"type": "plain_text", "text": f"$NOW Morning Brief — {today_str}"}},
        {"type": "section", "text": {"type": "mrkdwn", "text": header}},
        {"type": "divider"},
    ]
    for chunk in chunks:
        blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": chunk}})

    payload = {"blocks": blocks}
    try:
        resp = requests.post(webhook_url, json=payload, timeout=10)
        return resp.status_code == 200
    except Exception as exc:
        print(f"[slack] delivery failed: {exc}", file=sys.stderr)
        return False


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        print("ERROR: ANTHROPIC_API_KEY is not set.", file=sys.stderr)
        sys.exit(1)

    today_str = date.today().strftime("%B %d, %Y")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M UTC")

    print(f"=== $NOW Research Agent — {now_ts} ===\n")

    report = run_agent(today_str)

    print(report)
    print("\n" + "=" * 72)

    slack_url = os.environ.get("SLACK_WEBHOOK_URL")
    if slack_url:
        ok = send_to_slack(report, slack_url, today_str)
        print(f"[slack] {'delivered' if ok else 'delivery FAILED'}")
    else:
        print("[slack] SLACK_WEBHOOK_URL not set — skipping Slack delivery.")


if __name__ == "__main__":
    main()
