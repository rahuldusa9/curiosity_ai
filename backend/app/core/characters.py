"""Deterministic character catalog and lifetime-coin unlock milestones.

Matches lib/characters.ts exactly:
- Correct quiz answer: +5 coins (increments lifetime_coins_earned)
- Wrong quiz answer:   -1 coin (floored at 0, NEVER reduces lifetime_coins_earned)
- Unlocks are permanent and free to equip once unlocked.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from app.schemas.models import CharacterId, CharacterProgressItem

QUIZ_CORRECT_COIN_REWARD = 5
QUIZ_WRONG_COIN_PENALTY = 1


@dataclass(frozen=True)
class CharacterDefinition:
    id: CharacterId
    name: str
    species: str
    emoji: str
    personality: str
    tagline: str
    unlock_coins: int
    is_default: bool = False


CHARACTER_CATALOG: tuple[CharacterDefinition, ...] = (
    CharacterDefinition(
        id="curio",
        name="Curio",
        species="Panda",
        emoji="🐼",
        personality=(
            "A calm, observant panda who takes notes in the margins and celebrates "
            "every insight with quiet warmth."
        ),
        tagline="Your steady reading companion",
        unlock_coins=0,
        is_default=True,
    ),
    CharacterDefinition(
        id="fynix",
        name="Fynix",
        species="Fox",
        emoji="🦊",
        personality=(
            "Quick-witted and sharp-eyed, Fynix loves connecting distant ideas "
            "and spotting subtle patterns."
        ),
        tagline="Sharp instincts, curious mind",
        unlock_coins=50,
    ),
    CharacterDefinition(
        id="ollie",
        name="Ollie",
        species="Owl",
        emoji="🦉",
        personality=(
            "Thoughtful and unhurried, Ollie thrives on deep questions, clean logic, "
            "and late-evening reading."
        ),
        tagline="Quiet focus for deep dives",
        unlock_coins=100,
    ),
    CharacterDefinition(
        id="mochi",
        name="Mochi",
        species="Frog",
        emoji="🐸",
        personality=(
            "Easygoing and persistently cheerful, Mochi turns tricky concepts into "
            "refreshing aha moments."
        ),
        tagline="Calm leaps toward mastery",
        unlock_coins=175,
    ),
    CharacterDefinition(
        id="pip",
        name="Pip",
        species="Chick",
        emoji="🐥",
        personality=(
            "Bright, inquisitive, and endlessly energetic—Pip approaches every new "
            "subject with fresh momentum."
        ),
        tagline="Small spark, bright energy",
        unlock_coins=275,
    ),
    CharacterDefinition(
        id="bloop",
        name="Bloop",
        species="Whale",
        emoji="🐳",
        personality=(
            "Serene and expansive, Bloop collects wide-ranging knowledge from every "
            "ocean of inquiry."
        ),
        tagline="Vast curiosity, gentle pace",
        unlock_coins=400,
    ),
)

CHARACTER_BY_ID: dict[str, CharacterDefinition] = {c.id: c for c in CHARACTER_CATALOG}


def compute_unlocked_character_ids(
    lifetime_coins_earned: int,
    existing_unlocked: Iterable[str] = (),
) -> list[CharacterId]:
    safe_lifetime = max(0, int(lifetime_coins_earned))
    unlocked: set[CharacterId] = {"curio"}
    for cid in existing_unlocked:
        if cid in CHARACTER_BY_ID:
            unlocked.add(CHARACTER_BY_ID[cid].id)
    for item in CHARACTER_CATALOG:
        if safe_lifetime >= item.unlock_coins:
            unlocked.add(item.id)
    return [c.id for c in CHARACTER_CATALOG if c.id in unlocked]


def build_character_progress_list(
    lifetime_coins_earned: int,
    unlocked_ids: Iterable[str],
    selected_id: str,
) -> list[CharacterProgressItem]:
    safe_lifetime = max(0, int(lifetime_coins_earned))
    unlocked_set = set(compute_unlocked_character_ids(safe_lifetime, unlocked_ids))
    active_id: CharacterId = (
        CHARACTER_BY_ID[selected_id].id if selected_id in unlocked_set else "curio"
    )
    items: list[CharacterProgressItem] = []
    for c in CHARACTER_CATALOG:
        is_unlocked = c.id in unlocked_set
        if c.unlock_coins == 0 or is_unlocked:
            pct = 100
            remaining = 0
        else:
            pct = min(99, max(0, round((safe_lifetime / c.unlock_coins) * 100)))
            remaining = max(0, c.unlock_coins - safe_lifetime)
        items.append(
            CharacterProgressItem(
                id=c.id,
                name=c.name,
                species=c.species,
                emoji=c.emoji,
                personality=c.personality,
                tagline=c.tagline,
                unlock_coins=c.unlock_coins,
                is_default=c.is_default,
                unlocked=is_unlocked,
                selected=c.id == active_id,
                progress_percent=pct,
                coins_remaining=remaining,
            )
        )
    return items
