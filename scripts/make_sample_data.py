#!/usr/bin/env python3
"""
Generate a realistic synthetic T20 sample match for League Live.
Runs with zero downloads or external dependencies (Python 3.10+ stdlib only).
Outputs:
  - public/data/match_sample_01.json
  - public/data/matches.json (updates or creates the synthetic entry)
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data"


TEAMS = {
    "Mumbai Tide": {
        "short": "MT",
        "color": "#0284C7",
        "players": [
            {"id": "mt_1", "name": "Ishaan Verma", "role": "BAT"},
            {"id": "mt_2", "name": "Raghav Kulkarni", "role": "WK"},
            {"id": "mt_3", "name": "Surya Nair", "role": "BAT"},
            {"id": "mt_4", "name": "Tilak Rao", "role": "BAT"},
            {"id": "mt_5", "name": "Hardik Gill", "role": "AR"},
            {"id": "mt_6", "name": "Tim Cooper", "role": "AR"},
            {"id": "mt_7", "name": "Krunal Joshi", "role": "AR"},
            {"id": "mt_8", "name": "Jasprit Sen", "role": "BOWL"},
            {"id": "mt_9", "name": "Trent Brooks", "role": "BOWL"},
            {"id": "mt_10", "name": "Piyush Chawla", "role": "BOWL"},
            {"id": "mt_11", "name": "Akash Menon", "role": "BOWL"},
        ],
    },
    "Bengaluru Blaze": {
        "short": "BB",
        "color": "#E11D48",
        "players": [
            {"id": "bb_1", "name": "Virat Kapoor", "role": "BAT"},
            {"id": "bb_2", "name": "Faf Mercer", "role": "BAT"},
            {"id": "bb_3", "name": "Rajat Patidar", "role": "BAT"},
            {"id": "bb_4", "name": "Glenn Finch", "role": "AR"},
            {"id": "bb_5", "name": "Dinesh Shetty", "role": "WK"},
            {"id": "bb_6", "name": "Cameron Vance", "role": "AR"},
            {"id": "bb_7", "name": "Swapnil Iyer", "role": "AR"},
            {"id": "bb_8", "name": "Mohammed Tariq", "role": "BOWL"},
            {"id": "bb_9", "name": "Yash Dayal", "role": "BOWL"},
            {"id": "bb_10", "name": "Lockie Shaw", "role": "BOWL"},
            {"id": "bb_11", "name": "Karn Sharma", "role": "BOWL"},
        ],
    },
}


def sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-12.0, min(12.0, x))))


def heuristic_win_prob(
    innings: int,
    runs: int,
    wickets: int,
    balls_bowled: int,
    target: int,
) -> float:
    """
    Simple heuristic win probability for the CURRENT batting team.
    Innings 1: compares projected score vs par (175) adjusted for wickets in hand.
    Innings 2: compares required run rate vs expected chase capability + wickets.
    """
    balls_left = max(0, 120 - balls_bowled)
    wickets_left = max(0, 10 - wickets)

    if innings == 1:
        if balls_bowled == 0:
            return 0.50
        crr = runs * 6.0 / balls_bowled
        projected = runs + crr * (balls_left / 6.0) * (0.65 + 0.035 * wickets_left)
        # Par T20 1st-innings score ~174
        advantage = (projected - 174.0) / 24.0 + (wickets_left - 6) * 0.08
        return round(min(0.92, max(0.08, sigmoid(advantage))), 4)

    # 2nd innings chase
    runs_needed = target - runs
    if runs_needed <= 0:
        return 0.995
    if balls_left == 0 or wickets >= 10:
        return 0.005

    rrr = runs_needed * 6.0 / balls_left
    # Base T20 chaseable RRR ~9.1 when 10 wickets in hand, dropping steeply as wickets fall
    par_rrr = 6.3 + 0.28 * wickets_left
    pressure = (par_rrr - rrr) * 0.45 + (wickets_left - 5) * 0.10
    # Late-innings amplification
    if balls_left <= 18:
        pressure *= 1.35
    return round(min(0.99, max(0.01, sigmoid(pressure))), 4)


def pick_bowler_order(rng: random.Random, players: list[dict]) -> list[str]:
    """Generate a realistic 20-over bowling rotation using 5-6 bowlers (max 4 overs each)."""
    bowlers = [p["name"] for p in players if p["role"] in ("BOWL", "AR")]
    # Primary 5 bowlers: 4 bowlers + 1st AR, plus 6th option
    b_main = [p["name"] for p in players if p["role"] == "BOWL"]
    ars = [p["name"] for p in players if p["role"] == "AR"]
    # Build 20-over plan avoiding consecutive overs by same bowler
    # Powerplay (0-5): pace + spinner
    # Middle (6-14): spinners + ARs
    # Death (15-19): strike pacers
    p0, p1, p2, p3 = b_main[0], b_main[1], b_main[2], b_main[3]
    a0, a1 = ars[0], ars[1] if len(ars) > 1 else ars[0]
    plan = [
        p1, p0, p1, p0, p3, a0,   # overs 1-6 (PP)
        p2, a1, p2, a0, p2, p3,   # overs 7-12
        a0, p2, p3,               # overs 13-15
        p0, p1, p3, p0, p1,       # overs 16-20 (Death)
    ]
    # Verify max 4 overs and no back-to-back
    counts: dict[str, int] = {}
    for idx, b in enumerate(plan):
        counts[b] = counts.get(b, 0) + 1
        assert counts[b] <= 4, f"Bowler {b} exceeded 4 overs"
        if idx > 0:
            assert plan[idx] != plan[idx - 1], "Consecutive overs by same bowler"
    _ = rng
    return plan


def simulate_innings(
    rng: random.Random,
    innings_num: int,
    batting_team: str,
    bowling_team: str,
    bat_players: list[dict],
    bowl_players: list[dict],
    target: int = 0,
    scripted_beats: dict[int, dict] | None = None,
) -> tuple[list[dict], int, int]:
    """
    Simulate one T20 innings with realistic phase pacing, extras, and scripted
    dramatic turning points so the sample match is genuinely fun to replay.
    """
    bowler_plan = pick_bowler_order(rng, bowl_players)
    fielders_pool = [p["name"] for p in bowl_players]
    wk_name = next((p["name"] for p in bowl_players if p["role"] == "WK"), fielders_pool[0])

    batting_order = [p["name"] for p in bat_players]
    striker = batting_order[0]
    non_striker = batting_order[1]
    next_batter_idx = 2

    runs = 0
    wickets = 0
    legal_balls = 0
    balls: list[dict] = []
    scripted_beats = scripted_beats or {}

    for over in range(20):
        if wickets >= 10 or (innings_num == 2 and runs >= target):
            break

        bowler = bowler_plan[over]
        legal_in_over = 0

        while legal_in_over < 6:
            if wickets >= 10 or (innings_num == 2 and runs >= target):
                break

            ball_in_over = legal_in_over + 1
            ball_key = over * 6 + legal_in_over

            runs_batter = 0
            runs_extras = 0
            extra_type = None
            is_legal = True
            wicket_info = None

            beat = scripted_beats.get(ball_key)
            if beat:
                runs_batter = beat.get("runsBatter", 0)
                runs_extras = beat.get("runsExtras", 0)
                extra_type = beat.get("extraType")
                is_legal = beat.get("isLegal", True)
                if beat.get("wicket"):
                    kind = beat["wicket"]
                    if kind == "caught":
                        f = rng.choice([p for p in fielders_pool if p != bowler])
                        wicket_info = {"kind": "caught", "playerOut": striker, "fielders": [f]}
                    elif kind == "stumped":
                        wicket_info = {"kind": "stumped", "playerOut": striker, "fielders": [wk_name]}
                    elif kind == "run out":
                        f = rng.choice(fielders_pool)
                        wicket_info = {"kind": "run out", "playerOut": striker, "fielders": [f]}
                    else:
                        wicket_info = {"kind": kind, "playerOut": striker, "fielders": []}
            else:
                # Phase-aware outcome distribution
                in_pp = over < 6
                in_death = over >= 15
                extra_roll = rng.random()
                if extra_roll < 0.038:
                    # Wide
                    extra_type = "wides"
                    runs_extras = 1
                    is_legal = False
                elif extra_roll < 0.048:
                    # No-ball
                    extra_type = "noballs"
                    runs_extras = 1
                    is_legal = False
                    runs_batter = rng.choices([0, 1, 4, 6], weights=[35, 35, 20, 10])[0]
                else:
                    # Legal delivery
                    wicket_prob = 0.038 if in_pp else (0.044 if not in_death else 0.075)
                    if innings_num == 2 and (target - runs) / max(1, 120 - legal_balls) > 2.0:
                        wicket_prob += 0.025

                    if rng.random() < wicket_prob:
                        kind = rng.choices(
                            ["caught", "bowled", "lbw", "run out", "stumped"],
                            weights=[56, 20, 12, 8, 4],
                        )[0]
                        if kind == "caught":
                            f = rng.choice([p for p in fielders_pool if p != bowler])
                            wicket_info = {"kind": "caught", "playerOut": striker, "fielders": [f]}
                        elif kind == "stumped":
                            wicket_info = {"kind": "stumped", "playerOut": striker, "fielders": [wk_name]}
                        elif kind == "run out":
                            f = rng.choice(fielders_pool)
                            wicket_info = {"kind": "run out", "playerOut": striker, "fielders": [f]}
                        else:
                            wicket_info = {"kind": kind, "playerOut": striker, "fielders": []}
                    else:
                        if in_pp:
                            weights = [34, 34, 6, 1, 17, 8]  # 0,1,2,3,4,6
                        elif in_death:
                            weights = [22, 34, 9, 1, 18, 16]
                        else:
                            weights = [30, 42, 8, 2, 11, 7]
                        runs_batter = rng.choices([0, 1, 2, 3, 4, 6], weights=weights)[0]

            runs_total = runs_batter + runs_extras
            runs += runs_total
            if is_legal:
                legal_balls += 1
                legal_in_over += 1

            if wicket_info:
                wickets += 1

            wp_batting = heuristic_win_prob(
                innings=innings_num,
                runs=runs,
                wickets=wickets,
                balls_bowled=legal_balls,
                target=target,
            )
            wp_team1 = wp_batting if innings_num == 1 else round(1.0 - wp_batting, 4)

            over_label = f"{over}.{ball_in_over}" if is_legal else f"{over}.{legal_in_over}*"
            balls.append(
                {
                    "index": 0,  # filled after concatenating both innings
                    "innings": innings_num,
                    "battingTeam": batting_team,
                    "bowlingTeam": bowling_team,
                    "over": over,
                    "ball": ball_in_over,
                    "overLabel": over_label,
                    "batter": striker,
                    "nonStriker": non_striker,
                    "bowler": bowler,
                    "runsBatter": runs_batter,
                    "runsExtras": runs_extras,
                    "runsTotal": runs_total,
                    "extraType": extra_type,
                    "isLegal": is_legal,
                    "wicket": wicket_info,
                    "winProbBatting": wp_batting,
                    "winProbTeam1": wp_team1,
                }
            )

            # Rotate strike on odd batter runs (or odd bye/legbye)
            if wicket_info:
                if next_batter_idx < len(batting_order):
                    striker = batting_order[next_batter_idx]
                    next_batter_idx += 1
            elif runs_batter % 2 == 1:
                striker, non_striker = non_striker, striker

        # End of over: swap ends
        striker, non_striker = non_striker, striker

    return balls, runs, wickets


def build_sample_match() -> dict:
    rng = random.Random(29)
    team1 = "Mumbai Tide"
    team2 = "Bengaluru Blaze"

    # Script dramatic moments so the win-prob chart has unmistakable swings
    inn1_beats = {
        14: {"runsBatter": 6},
        27: {"wicket": "bowled"},
        58: {"runsBatter": 6},
        79: {"wicket": "caught"},
        104: {"runsBatter": 6},
        112: {"runsBatter": 4},
        116: {"wicket": "lbw"},
        119: {"runsBatter": 6},
    }
    inn1_balls, inn1_runs, inn1_wickets = simulate_innings(
        rng=rng,
        innings_num=1,
        batting_team=team1,
        bowling_team=team2,
        bat_players=TEAMS[team1]["players"],
        bowl_players=TEAMS[team2]["players"],
        target=0,
        scripted_beats=inn1_beats,
    )
    target = inn1_runs + 1

    # Script 2nd innings chase with a mini-collapse & last-over finish
    inn2_beats = {
        8: {"runsBatter": 4},
        22: {"wicket": "caught"},
        49: {"runsBatter": 6},
        71: {"wicket": "bowled"},
        74: {"wicket": "lbw"},
        95: {"runsBatter": 6},
        108: {"wicket": "caught"},
        115: {"runsBatter": 6},
        117: {"runsBatter": 4},
    }
    inn2_balls, inn2_runs, inn2_wickets = simulate_innings(
        rng=rng,
        innings_num=2,
        batting_team=team2,
        bowling_team=team1,
        bat_players=TEAMS[team2]["players"],
        bowl_players=TEAMS[team1]["players"],
        target=target,
        scripted_beats=inn2_beats,
    )

    all_balls = inn1_balls + inn2_balls
    for idx, b in enumerate(all_balls):
        b["index"] = idx

    winner = team2 if inn2_runs >= target else team1
    if inn2_runs == inn1_runs:
        winner = team1

    margin = (
        f"{10 - inn2_wickets} wickets"
        if inn2_runs >= target
        else f"{inn1_runs - inn2_runs} runs"
    )

    return {
        "id": "sample_01",
        "source": "synthetic sample",
        "title": f"{team1} vs {team2}",
        "venue": "Wankhede Stadium, Mumbai",
        "date": "2026-04-12",
        "teams": TEAMS,
        "inningsOrder": [team1, team2],
        "firstInningsScore": f"{inn1_runs}/{inn1_wickets}",
        "secondInningsScore": f"{inn2_runs}/{inn2_wickets}",
        "target": target,
        "winner": winner,
        "resultText": f"{winner} won by {margin}",
        "balls": all_balls,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    match = build_sample_match()
    match_file = OUT_DIR / "match_sample_01.json"
    with match_file.open("w", encoding="utf-8") as f:
        json.dump(match, f, indent=2)

    index_path = OUT_DIR / "matches.json"
    existing_matches = []
    model_metrics = None
    if index_path.exists():
        try:
            old = json.loads(index_path.read_text(encoding="utf-8"))
            existing_matches = [
                m for m in old.get("matches", []) if m.get("id") != "sample_01"
            ]
            model_metrics = old.get("modelMetrics")
        except Exception:
            existing_matches = []

    sample_entry = {
        "id": match["id"],
        "title": match["title"],
        "teams": match["inningsOrder"],
        "shortTeams": [
            TEAMS[match["inningsOrder"][0]]["short"],
            TEAMS[match["inningsOrder"][1]]["short"],
        ],
        "venue": match["venue"],
        "date": match["date"],
        "source": match["source"],
        "file": "match_sample_01.json",
        "summary": f"{match['firstInningsScore']} vs {match['secondInningsScore']} — {match['resultText']}",
        "totalBalls": len(match["balls"]),
        "winner": match["winner"],
    }

    payload: dict = {"matches": [sample_entry] + existing_matches}
    if model_metrics:
        payload["modelMetrics"] = model_metrics

    with index_path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    print(
        f"Generated {match_file} ({len(match['balls'])} deliveries, "
        f"{match['firstInningsScore']} vs {match['secondInningsScore']}, {match['resultText']})"
    )


if __name__ == "__main__":
    main()
