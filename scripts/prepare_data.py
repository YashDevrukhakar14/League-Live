#!/usr/bin/env python3
"""
Optional data upgrade script for League Live.
Downloads Cricsheet IPL JSON archive (https://cricsheet.org/downloads/ipl_json.zip),
parses ball-by-ball deliveries, trains a HistGradientBoostingClassifier win-probability
model against a LogisticRegression baseline, and exports 3 contrasting matches
(close finish, big chase, collapse; preferring 2026) to /public/data.

If download fails or offline, prints clear manual download instructions and exits cleanly.
"""

from __future__ import annotations

import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

try:
    import numpy as np
    import pandas as pd
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import brier_score_loss, log_loss
except ImportError as exc:
    print("Missing Python packages. Install with: pip install -r scripts/requirements.txt")
    print(f"Details: {exc}")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data"
CACHE_ZIP = ROOT / "scripts" / "ipl_json.zip"
CRICSHEET_URL = "https://cricsheet.org/downloads/ipl_json.zip"

TEAM_COLORS = {
    "Chennai Super Kings": ("CSK", "#EAB308"),
    "Mumbai Indians": ("MI", "#0284C7"),
    "Royal Challengers Bengaluru": ("RCB", "#DC2626"),
    "Royal Challengers Bangalore": ("RCB", "#DC2626"),
    "Kolkata Knight Riders": ("KKR", "#7C3AED"),
    "Sunrisers Hyderabad": ("SRH", "#EA580C"),
    "Rajasthan Royals": ("RR", "#DB2777"),
    "Delhi Capitals": ("DC", "#2563EB"),
    "Punjab Kings": ("PBKS", "#E11D48"),
    "Gujarat Titans": ("GT", "#0F766E"),
    "Lucknow Super Giants": ("LSG", "#06B6D4"),
}


def short_team(name: str) -> tuple[str, str]:
    if name in TEAM_COLORS:
        return TEAM_COLORS[name]
    words = [w for w in name.split() if w]
    code = "".join(w[0].upper() for w in words[:3])[:4] or name[:3].upper()
    return code, "#0EA5E9"


def ensure_zip() -> Path:
    if CACHE_ZIP.exists() and CACHE_ZIP.stat().st_size > 100_000:
        print(f"Using cached {CACHE_ZIP}")
        return CACHE_ZIP

    print(f"Downloading {CRICSHEET_URL} ...")
    try:
        req = urllib.request.Request(
            CRICSHEET_URL,
            headers={"User-Agent": "LeagueLive-DataPrep/1.0"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
        CACHE_ZIP.write_bytes(data)
        print(f"Saved {len(data) / 1e6:.2f} MB to {CACHE_ZIP}")
        return CACHE_ZIP
    except Exception as err:
        print("\nCould not download Cricsheet IPL JSON automatically.")
        print(f"Reason: {err}")
        print("\nManual instructions:")
        print(f"  1. Download {CRICSHEET_URL} in your browser.")
        print(f"  2. Save it to: {CACHE_ZIP}")
        print("  3. Re-run: python scripts/prepare_data.py")
        sys.exit(0)


def parse_match_deliveries(match_id: str, raw: dict) -> tuple[list[dict], dict | None]:
    info = raw.get("info", {})
    innings_list = raw.get("innings", [])
    outcome = info.get("outcome", {})
    winner = outcome.get("winner")
    if not winner or len(innings_list) < 2:
        return [], None

    # Skip super overs or non-standard games
    if len(innings_list) > 2:
        innings_list = innings_list[:2]

    dates = info.get("dates", ["2024-01-01"])
    date_str = str(dates[0])
    year = int(date_str[:4]) if date_str[:4].isdigit() else 2024

    rows: list[dict] = []
    first_innings_runs = 0
    inn_summaries: list[tuple[int, int]] = []

    for inn_idx, inn in enumerate(innings_list, start=1):
        batting_team = inn.get("team", f"Team {inn_idx}")
        all_teams = info.get("teams", [])
        bowling_team = next((t for t in all_teams if t != batting_team), "Opponent")
        target = first_innings_runs + 1 if inn_idx == 2 else 0

        cum_runs = 0
        cum_wickets = 0
        legal_balls = 0

        for over_obj in inn.get("overs", []):
            over_num = int(over_obj.get("over", 0))
            legal_in_over = 0
            for d in over_obj.get("deliveries", []):
                runs_obj = d.get("runs", {})
                runs_batter = int(runs_obj.get("batter", 0))
                runs_extras = int(runs_obj.get("extras", 0))
                runs_total = int(runs_obj.get("total", runs_batter + runs_extras))
                extras_dict = d.get("extras", {})
                extra_type = next(iter(extras_dict.keys()), None)
                is_legal = extra_type not in ("wides", "noballs")

                cum_runs += runs_total
                if is_legal:
                    legal_balls += 1
                    legal_in_over += 1

                wicket_info = None
                wickets_list = d.get("wickets", [])
                if wickets_list:
                    w = wickets_list[0]
                    cum_wickets += 1
                    fielders = [
                        f.get("name", "") for f in w.get("fielders", []) if f.get("name")
                    ]
                    wicket_info = {
                        "kind": w.get("kind", "out"),
                        "playerOut": w.get("player_out", d.get("batter")),
                        "fielders": fielders,
                    }

                balls_left = max(0, 120 - legal_balls)
                crr = (cum_runs * 6.0 / legal_balls) if legal_balls > 0 else 6.0
                if inn_idx == 2 and balls_left > 0:
                    rrr = max(0.0, (target - cum_runs) * 6.0 / balls_left)
                elif inn_idx == 2:
                    rrr = 36.0 if cum_runs < target else 0.0
                else:
                    rrr = 0.0

                rows.append(
                    {
                        "match_id": match_id,
                        "year": year,
                        "innings": inn_idx,
                        "batting_team": batting_team,
                        "bowling_team": bowling_team,
                        "over": over_num,
                        "ball": max(1, legal_in_over),
                        "overLabel": f"{over_num}.{legal_in_over}"
                        if is_legal
                        else f"{over_num}.{legal_in_over}*",
                        "batter": d.get("batter", "Unknown"),
                        "nonStriker": d.get("non_striker", "Unknown"),
                        "bowler": d.get("bowler", "Unknown"),
                        "runsBatter": runs_batter,
                        "runsExtras": runs_extras,
                        "runsTotal": runs_total,
                        "extraType": extra_type,
                        "isLegal": is_legal,
                        "wicket": wicket_info,
                        "runs": cum_runs,
                        "wickets": cum_wickets,
                        "balls_left": balls_left,
                        "target": target,
                        "crr": round(crr, 3),
                        "rrr": round(rrr, 3),
                        "y_bat_win": 1 if batting_team == winner else 0,
                    }
                )

        inn_summaries.append((cum_runs, cum_wickets))
        if inn_idx == 1:
            first_innings_runs = cum_runs

    meta = {
        "match_id": match_id,
        "year": year,
        "date": date_str,
        "venue": info.get("venue", "Unknown Venue"),
        "teams": info.get("teams", []),
        "players": info.get("players", {}),
        "winner": winner,
        "outcome": outcome,
        "inn1": inn_summaries[0],
        "inn2": inn_summaries[1],
        "total_balls": len(rows),
    }
    return rows, meta


def infer_player_role(name: str, deliveries: list[dict]) -> str:
    batted = sum(1 for d in deliveries if d["batter"] == name)
    bowled = sum(1 for d in deliveries if d["bowler"] == name)
    stumped = sum(
        1
        for d in deliveries
        if d["wicket"]
        and d["wicket"]["kind"] == "stumped"
        and name in d["wicket"].get("fielders", [])
    )
    if stumped > 0:
        return "WK"
    if batted >= 6 and bowled >= 6:
        return "AR"
    if bowled >= 6:
        return "BOWL"
    return "BAT"


def pick_three_contrasting_matches(metas: list[dict]) -> list[tuple[str, dict]]:
    """
    Pick 3 contrasting matches (preferring 2026, falling back to latest seasons):
    1. Close finish (decided by <= 5 runs or <= 2 wickets or last 2 balls)
    2. Big chase (winning 2nd innings >= 190)
    3. Collapse (innings with <= 125 all out or >= 8 wickets lost at low score)
    """
    sorted_metas = sorted(metas, key=lambda m: (m["year"], m["date"]), reverse=True)
    chosen: list[tuple[str, dict]] = []
    used_ids: set[str] = set()

    def is_close(m: dict) -> bool:
        by = m["outcome"].get("by", {})
        return (by.get("runs", 99) <= 6) or (by.get("wickets", 99) <= 2)

    def is_big_chase(m: dict) -> bool:
        return m["inn2"][0] >= 188 and m["winner"] == m["teams"][1] if len(m["teams"]) >= 2 else False

    def is_collapse(m: dict) -> bool:
        return (m["inn1"][0] <= 130 and m["inn1"][1] >= 8) or (
            m["inn2"][0] <= 130 and m["inn2"][1] >= 8
        )

    for label, pred in [
        ("Close Finish", is_close),
        ("Big Chase", is_big_chase),
        ("Bowling Collapse", is_collapse),
    ]:
        # Prefer 2026 first, then any year
        match = next((m for m in sorted_metas if m["year"] >= 2026 and pred(m) and m["match_id"] not in used_ids), None)
        if not match:
            match = next((m for m in sorted_metas if pred(m) and m["match_id"] not in used_ids), None)
        if not match:
            match = next((m for m in sorted_metas if m["match_id"] not in used_ids), None)
        if match:
            used_ids.add(match["match_id"])
            chosen.append((label, match))

    return chosen


def main() -> None:
    zip_path = ensure_zip()
    all_rows: list[dict] = []
    metas: dict[str, dict] = {}
    match_deliveries: dict[str, list[dict]] = {}

    with zipfile.ZipFile(zip_path, "r") as zf:
        json_names = [n for n in zf.namelist() if n.endswith(".json")]
        print(f"Parsing {len(json_names)} match files from archive...")
        for name in json_names:
            match_id = Path(name).stem
            try:
                raw = json.loads(zf.read(name).decode("utf-8"))
            except Exception:
                continue
            rows, meta = parse_match_deliveries(match_id, raw)
            if rows and meta:
                all_rows.extend(rows)
                metas[match_id] = meta
                match_deliveries[match_id] = rows

    df = pd.DataFrame(all_rows)
    if df.empty:
        print("No valid matches parsed.")
        sys.exit(1)

    features = ["innings", "runs", "wickets", "balls_left", "target", "crr", "rrr"]
    years_present = sorted(df["year"].unique().tolist())
    print(f"Dataset spans years {years_present[0]}..{years_present[-1]} ({len(df)} deliveries across {len(metas)} matches)")

    train_df = df[df["year"] <= 2024]
    val_df = df[df["year"] == 2025]
    test_df = df[df["year"] >= 2026]

    if train_df.empty:
        # Fallback if archive has unexpected year distribution
        cutoff = df["year"].max() - 1
        train_df = df[df["year"] < cutoff]
        val_df = df[df["year"] == cutoff]
        test_df = df[df["year"] > cutoff]

    X_train, y_train = train_df[features], train_df["y_bat_win"]

    baseline = LogisticRegression(max_iter=500)
    baseline.fit(X_train, y_train)

    hgb = HistGradientBoostingClassifier(
        max_iter=200,
        max_depth=5,
        learning_rate=0.06,
        random_state=42,
    )
    hgb.fit(X_train, y_train)

    metrics_report: dict = {
        "features": features,
        "trainDeliveries": int(len(train_df)),
        "splits": {},
    }

    for split_name, split_df in [("val_2025", val_df), ("test_2026", test_df)]:
        if split_df.empty:
            continue
        Xs, ys = split_df[features], split_df["y_bat_win"]
        p_base = np.clip(baseline.predict_proba(Xs)[:, 1], 1e-4, 1 - 1e-4)
        p_hgb = np.clip(hgb.predict_proba(Xs)[:, 1], 1e-4, 1 - 1e-4)
        metrics_report["splits"][split_name] = {
            "deliveries": int(len(split_df)),
            "baselineLogLoss": round(float(log_loss(ys, p_base)), 4),
            "baselineBrier": round(float(brier_score_loss(ys, p_base)), 4),
            "hgbLogLoss": round(float(log_loss(ys, p_hgb)), 4),
            "hgbBrier": round(float(brier_score_loss(ys, p_hgb)), 4),
        }
        print(
            f"[{split_name}] Logistic log-loss={metrics_report['splits'][split_name]['baselineLogLoss']} "
            f"Brier={metrics_report['splits'][split_name]['baselineBrier']} | "
            f"HistGBM log-loss={metrics_report['splits'][split_name]['hgbLogLoss']} "
            f"Brier={metrics_report['splits'][split_name]['hgbBrier']}"
        )

    picked = pick_three_contrasting_matches(list(metas.values()))
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    exported_entries = []
    for tag, meta in picked:
        mid = meta["match_id"]
        rows = match_deliveries[mid]
        m_df = pd.DataFrame(rows)
        probs = np.clip(hgb.predict_proba(m_df[features])[:, 1], 0.01, 0.99)

        team1 = rows[0]["batting_team"]
        team2 = rows[0]["bowling_team"]
        t1_short, t1_color = short_team(team1)
        t2_short, t2_color = short_team(team2)

        teams_payload = {}
        for t_name, t_short, t_color in [
            (team1, t1_short, t1_color),
            (team2, t2_short, t2_color),
        ]:
            raw_players = meta["players"].get(t_name, [])[:11]
            teams_payload[t_name] = {
                "short": t_short,
                "color": t_color,
                "players": [
                    {
                        "id": f"{t_short.lower()}_{idx + 1}",
                        "name": p_name,
                        "role": infer_player_role(p_name, rows),
                    }
                    for idx, p_name in enumerate(raw_players)
                ],
            }

        balls_out = []
        for idx, (r, p_bat) in enumerate(zip(rows, probs)):
            wp_bat = round(float(p_bat), 4)
            wp_t1 = wp_bat if r["innings"] == 1 else round(1.0 - wp_bat, 4)
            balls_out.append(
                {
                    "index": idx,
                    "innings": r["innings"],
                    "battingTeam": r["batting_team"],
                    "bowlingTeam": r["bowling_team"],
                    "over": r["over"],
                    "ball": r["ball"],
                    "overLabel": r["overLabel"],
                    "batter": r["batter"],
                    "nonStriker": r["nonStriker"],
                    "bowler": r["bowler"],
                    "runsBatter": r["runsBatter"],
                    "runsExtras": r["runsExtras"],
                    "runsTotal": r["runsTotal"],
                    "extraType": r["extraType"],
                    "isLegal": r["isLegal"],
                    "wicket": r["wicket"],
                    "winProbBatting": wp_bat,
                    "winProbTeam1": wp_t1,
                }
            )

        by = meta["outcome"].get("by", {})
        margin = (
            f"{by['runs']} runs"
            if "runs" in by
            else f"{by.get('wickets', '?')} wickets"
        )
        out_id = f"cricsheet_{mid}"
        out_file = f"match_{out_id}.json"
        match_payload = {
            "id": out_id,
            "source": "Cricsheet",
            "title": f"{team1} vs {team2}",
            "venue": meta["venue"],
            "date": meta["date"],
            "teams": teams_payload,
            "inningsOrder": [team1, team2],
            "firstInningsScore": f"{meta['inn1'][0]}/{meta['inn1'][1]}",
            "secondInningsScore": f"{meta['inn2'][0]}/{meta['inn2'][1]}",
            "target": meta["inn1"][0] + 1,
            "winner": meta["winner"],
            "resultText": f"{meta['winner']} won by {margin}",
            "balls": balls_out,
        }

        out_path = OUT_DIR / out_file
        out_path.write_text(json.dumps(match_payload, separators=(",", ":")), encoding="utf-8")
        size_kb = out_path.stat().st_size / 1024
        print(f"Exported {tag}: {out_file} ({size_kb:.1f} KB)")

        exported_entries.append(
            {
                "id": out_id,
                "title": match_payload["title"],
                "teams": [team1, team2],
                "shortTeams": [t1_short, t2_short],
                "venue": meta["venue"],
                "date": meta["date"],
                "source": "Cricsheet",
                "file": out_file,
                "summary": f"{tag} • {match_payload['firstInningsScore']} vs {match_payload['secondInningsScore']}",
                "totalBalls": len(balls_out),
                "winner": meta["winner"],
            }
        )

    index_path = OUT_DIR / "matches.json"
    existing = []
    if index_path.exists():
        old = json.loads(index_path.read_text(encoding="utf-8"))
        existing = [m for m in old.get("matches", []) if m.get("source") == "synthetic sample"]

    index_payload = {
        "matches": existing + exported_entries,
        "modelMetrics": metrics_report,
    }
    index_path.write_text(json.dumps(index_payload, indent=2), encoding="utf-8")
    print(f"Updated {index_path} with {len(exported_entries)} Cricsheet matches.")


if __name__ == "__main__":
    main()
