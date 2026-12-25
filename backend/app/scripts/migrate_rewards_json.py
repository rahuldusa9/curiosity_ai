"""Idempotently migrate local `.data/rewards.json` balances and ledger entries into MongoDB.

Usage (from backend/):
    python -m app.scripts.migrate_rewards_json --source ../.data/rewards.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.core.characters import compute_unlocked_character_ids
from app.core.scoring import now_iso
from app.db.mongo import MongoManager


def migrate_rewards_file(source_path: Path, mongo: MongoManager, *, dry_run: bool = False) -> dict[str, int]:
    if not source_path.exists():
        raise FileNotFoundError(f"Source file not found: {source_path}")

    raw = json.loads(source_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("Expected JSON object at root of rewards.json")

    wallets: dict[str, Any] = raw.get("wallets") or {}
    transactions: dict[str, Any] = raw.get("transactions") or {}

    stats = {"wallets_migrated": 0, "wallets_skipped_newer": 0, "tx_inserted": 0, "tx_duplicate": 0}
    db = mongo.db

    for user_id, wallet in wallets.items():
        if not isinstance(wallet, dict) or not str(user_id).startswith("usr_"):
            continue
        incoming_lifetime = max(0, int(wallet.get("lifetime_coins_earned") or 0))
        incoming_balance = max(0, int(wallet.get("coin_balance") or 0))
        incoming_updated = str(wallet.get("updated_at") or now_iso())
        existing = db["user_characters"].find_one({"user_id": user_id}, {"_id": 0})
        if existing and int(existing.get("lifetime_coins_earned") or 0) > incoming_lifetime:
            stats["wallets_skipped_newer"] += 1
            continue

        unlocked = compute_unlocked_character_ids(
            max(incoming_lifetime, int(existing.get("lifetime_coins_earned") or 0) if existing else 0),
            wallet.get("unlocked_character_ids") or ["curio"],
        )
        selected = str(wallet.get("selected_character_id") or "curio")
        if selected not in unlocked:
            selected = "curio"

        if not dry_run:
            db["user_characters"].update_one(
                {"user_id": user_id},
                {
                    "$set": {
                        "user_id": user_id,
                        "coin_balance": incoming_balance,
                        "lifetime_coins_earned": incoming_lifetime,
                        "unlocked_character_ids": unlocked,
                        "selected_character_id": selected,
                        "updated_at": incoming_updated,
                    }
                },
                upsert=True,
            )
        stats["wallets_migrated"] += 1

    for user_id, tx_list in transactions.items():
        if not isinstance(tx_list, list) or not str(user_id).startswith("usr_"):
            continue
        for tx in tx_list:
            if not isinstance(tx, dict):
                continue
            question_key = str(tx.get("question_key") or "")
            if not question_key:
                continue
            doc = {
                "user_id": user_id,
                "tx_id": str(tx.get("tx_id") or f"migrated_{question_key}"),
                "question_key": question_key,
                "quiz_id": str(tx.get("quiz_id") or ""),
                "question_id": str(tx.get("question_id") or ""),
                "topic": str(tx.get("topic") or "Knowledge"),
                "outcome": "correct" if tx.get("outcome") == "correct" else "incorrect",
                "delta": int(tx.get("delta") or 0),
                "applied_delta": int(tx.get("applied_delta") or 0),
                "balance_after": max(0, int(tx.get("balance_after") or 0)),
                "created_at": str(tx.get("created_at") or now_iso()),
            }
            if dry_run:
                stats["tx_inserted"] += 1
                continue
            try:
                db["coin_transactions"].insert_one(doc)
                stats["tx_inserted"] += 1
            except DuplicateKeyError:
                stats["tx_duplicate"] += 1

    return stats


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate Curiosity rewards.json to MongoDB Atlas")
    parser.add_argument("--source", type=Path, default=Path("../.data/rewards.json"))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    settings = get_settings()
    mongo = MongoManager(settings)
    if not mongo.connect():
        raise SystemExit("MONGODB_URI is required to run migration.")
    try:
        result = migrate_rewards_file(args.source, mongo, dry_run=args.dry_run)
        print(json.dumps({"dry_run": args.dry_run, **result}, indent=2))
    finally:
        mongo.close()


if __name__ == "__main__":
    main()
