"""Complete Pydantic v2 models with exact parity to the Next.js TypeScript schemas."""

from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator

PaletteId = Literal[
    "ivory_charcoal",
    "ivory_forest",
    "deep_teal_mint",
    "midnight_navy",
    "sage_forest",
    "burgundy_cream",
    "amber_umber",
    "indigo_lavender",
    "graphite_cyan",
]

CompositionMode = Literal[
    "editorial",
    "split_feature",
    "comparison_board",
    "data_brief",
    "chronicle",
    "theorem_sheet",
    "concept_grid",
]

HeadingScale = Literal["display", "large", "medium", "small"]
DensityMode = Literal["airy", "balanced", "compact"]
AccentEmphasis = Literal["restrained", "editorial", "vivid"]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
PreferredLength = Literal["concise", "balanced", "deep"]
CharacterId = Literal["curio", "fynix", "ollie", "mochi", "pip", "bloop"]
InteractionEventType = Literal["impression", "dwell", "quick_skip", "revisit", "scroll_progress"]


class DesignSpec(BaseModel):
    palette: PaletteId = "ivory_charcoal"
    composition: CompositionMode = "editorial"
    heading_scale: HeadingScale = "medium"
    density: DensityMode = "balanced"
    accent_emphasis: AccentEmphasis = "editorial"


class RichTextSegment(BaseModel):
    text: str = Field(min_length=1)
    style: Literal["plain", "strong", "italic", "code", "accent"] = "plain"


# ---------------------------------------------------------------------------
# All 23 ContentBlock primitives matching components/renderer/DynamicSlideRenderer.tsx
# ---------------------------------------------------------------------------


class HeadingBlock(BaseModel):
    type: Literal["heading"] = "heading"
    text: str = Field(min_length=1)
    eyebrow: str | None = None


class SubheadingBlock(BaseModel):
    type: Literal["subheading"] = "subheading"
    text: str = Field(min_length=1)


class ParagraphBlock(BaseModel):
    type: Literal["paragraph"] = "paragraph"
    text: str = Field(min_length=1)


class RichTextBlock(BaseModel):
    type: Literal["rich_text"] = "rich_text"
    segments: list[RichTextSegment] = Field(min_length=1)


class HighlightBlock(BaseModel):
    type: Literal["highlight"] = "highlight"
    text: str = Field(min_length=1)
    label: str | None = None


class MetricCalloutBlock(BaseModel):
    type: Literal["metric_callout"] = "metric_callout"
    value: str = Field(min_length=1)
    label: str = Field(min_length=1)
    context: str | None = None


class OrderedListBlock(BaseModel):
    type: Literal["ordered_list"] = "ordered_list"
    title: str | None = None
    items: list[str] = Field(min_length=1)


class UnorderedListBlock(BaseModel):
    type: Literal["unordered_list"] = "unordered_list"
    title: str | None = None
    items: list[str] = Field(min_length=1)


class ComparisonColumn(BaseModel):
    heading: str = Field(min_length=1)
    body: str = Field(min_length=1)
    points: list[str] = Field(default_factory=list)


class ComparisonBlock(BaseModel):
    type: Literal["comparison"] = "comparison"
    title: str | None = None
    columns: list[ComparisonColumn] = Field(min_length=2, max_length=3)


class ExampleBlock(BaseModel):
    type: Literal["example"] = "example"
    title: str = Field(min_length=1)
    body: str = Field(min_length=1)
    takeaway: str | None = None


class TimelineEvent(BaseModel):
    marker: str = Field(min_length=1)
    title: str = Field(min_length=1)
    detail: str = Field(min_length=1)


class TimelineBlock(BaseModel):
    type: Literal["timeline"] = "timeline"
    title: str | None = None
    events: list[TimelineEvent] = Field(min_length=2)


class EquationVariable(BaseModel):
    symbol: str = Field(min_length=1)
    meaning: str = Field(min_length=1)


class EquationBlock(BaseModel):
    type: Literal["equation"] = "equation"
    latex: str = Field(min_length=1)
    caption: str | None = None
    variables: list[EquationVariable] = Field(default_factory=list)


class CodeBlock(BaseModel):
    type: Literal["code"] = "code"
    language: str = Field(min_length=1)
    code: str = Field(min_length=1)
    caption: str | None = None


class TableBlock(BaseModel):
    type: Literal["table"] = "table"
    caption: str | None = None
    headers: list[str] = Field(min_length=2)
    rows: list[list[str]] = Field(min_length=1)


class BarDatum(BaseModel):
    label: str = Field(min_length=1)
    value: float


class BarChartBlock(BaseModel):
    type: Literal["bar_chart"] = "bar_chart"
    title: str = Field(min_length=1)
    unit: str | None = None
    data: list[BarDatum] = Field(min_length=2)


class LinePoint(BaseModel):
    x: str = Field(min_length=1)
    y: float


class LineChartBlock(BaseModel):
    type: Literal["line_chart"] = "line_chart"
    title: str = Field(min_length=1)
    x_label: str | None = None
    y_label: str | None = None
    points: list[LinePoint] = Field(min_length=2)


class ScatterPoint(BaseModel):
    x: float
    y: float
    label: str | None = None


class ScatterChartBlock(BaseModel):
    type: Literal["scatter_chart"] = "scatter_chart"
    title: str = Field(min_length=1)
    x_label: str = Field(min_length=1)
    y_label: str = Field(min_length=1)
    points: list[ScatterPoint] = Field(min_length=3)


class ProcessStep(BaseModel):
    title: str = Field(min_length=1)
    detail: str | None = None


class ProcessFlowBlock(BaseModel):
    type: Literal["process_flow"] = "process_flow"
    title: str | None = None
    steps: list[ProcessStep] = Field(min_length=2)


class DiagramNode(BaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    role: Literal["primary", "secondary", "muted"] = "primary"


class DiagramEdge(BaseModel):
    source: str = Field(min_length=1)
    target: str = Field(min_length=1)
    label: str | None = None


class RelationshipDiagramBlock(BaseModel):
    type: Literal["relationship_diagram"] = "relationship_diagram"
    title: str | None = None
    nodes: list[DiagramNode] = Field(min_length=2)
    edges: list[DiagramEdge] = Field(min_length=1)


class HierarchyNode(BaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    parent_id: str | None = None


class HierarchyDiagramBlock(BaseModel):
    type: Literal["hierarchy_diagram"] = "hierarchy_diagram"
    title: str | None = None
    nodes: list[HierarchyNode] = Field(min_length=2)


class GridItem(BaseModel):
    title: str = Field(min_length=1)
    body: str = Field(min_length=1)
    tag: str | None = None


class GridBlock(BaseModel):
    type: Literal["grid"] = "grid"
    columns: Literal[2, 3] = 2
    items: list[GridItem] = Field(min_length=2)


class DividerBlock(BaseModel):
    type: Literal["divider"] = "divider"
    label: str | None = None


class SummaryBlock(BaseModel):
    type: Literal["summary"] = "summary"
    title: str = Field(min_length=1)
    text: str = Field(min_length=1)


ContentBlock = Annotated[
    Union[
        HeadingBlock,
        SubheadingBlock,
        ParagraphBlock,
        RichTextBlock,
        HighlightBlock,
        MetricCalloutBlock,
        OrderedListBlock,
        UnorderedListBlock,
        ComparisonBlock,
        ExampleBlock,
        TimelineBlock,
        EquationBlock,
        CodeBlock,
        TableBlock,
        BarChartBlock,
        LineChartBlock,
        ScatterChartBlock,
        ProcessFlowBlock,
        RelationshipDiagramBlock,
        HierarchyDiagramBlock,
        GridBlock,
        DividerBlock,
        SummaryBlock,
    ],
    Field(discriminator="type"),
]

# Explicit count guard used by tests to verify renderer contract parity.
CONTENT_BLOCK_TYPE_NAMES: tuple[str, ...] = (
    "heading",
    "subheading",
    "paragraph",
    "rich_text",
    "highlight",
    "metric_callout",
    "ordered_list",
    "unordered_list",
    "comparison",
    "example",
    "timeline",
    "equation",
    "code",
    "table",
    "bar_chart",
    "line_chart",
    "scatter_chart",
    "process_flow",
    "relationship_diagram",
    "hierarchy_diagram",
    "grid",
    "divider",
    "summary",
)


# ---------------------------------------------------------------------------
# Discover, Knowledge Carousel, Preferences & Personalization
# ---------------------------------------------------------------------------


class DiscoverCard(BaseModel):
    schema_version: Literal[1] = 1
    content_id: str
    concept_id: str
    concept: str
    subject: str
    difficulty: DifficultyLevel
    language: str
    summary_blurb: str
    design: DesignSpec
    blocks: list[ContentBlock] = Field(min_length=2)
    related_concepts: list[str]
    word_count: int = Field(ge=0)
    estimated_read_seconds: int = Field(ge=1)
    generation_model: str
    created_at: str


class FeedResponse(BaseModel):
    items: list[DiscoverCard]
    next_cursor: str | None
    has_more: bool = True
    generated_count: int
    reused_count: int = 0


class FeedGenerateRequest(BaseModel):
    count: int = Field(default=5, ge=1, le=5)
    exclude_content_ids: list[str] = Field(default_factory=list, max_length=80)
    avoid_headings: list[str] = Field(default_factory=list, max_length=20)


class KnowledgePage(BaseModel):
    page_index: int = Field(ge=0, le=9)
    page_title: str
    pedagogical_role: str
    design: DesignSpec
    blocks: list[ContentBlock] = Field(min_length=2)
    word_count: int = Field(ge=0)
    estimated_read_seconds: int = Field(ge=1)


class KnowledgeCarousel(BaseModel):
    schema_version: Literal[1] = 1
    type: Literal["carousel"] = "carousel"
    carousel_id: str
    topic: str
    subject: str
    difficulty: DifficultyLevel
    language: str
    pages: list[KnowledgePage] = Field(min_length=10, max_length=10)
    generation_model: str
    created_at: str


class KnowledgeGenerateRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=200)

    @field_validator("topic")
    @classmethod
    def sanitize_topic(cls, value: str) -> str:
        cleaned = " ".join(value.replace("<", "").replace(">", "").split())
        if len(cleaned) < 2:
            raise ValueError("Please enter a meaningful educational topic.")
        return cleaned


class UserPreferences(BaseModel):
    explicit_interests: list[str] = Field(default_factory=list)
    excluded_subjects: list[str] = Field(default_factory=list)
    subject_weights: dict[str, float] = Field(default_factory=dict)
    complexity: DifficultyLevel = "intermediate"
    preferred_length: PreferredLength = "balanced"
    language: str = "en"
    personalization_enabled: bool = True
    onboarding_completed: bool = False


class PreferencesPatchRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    explicit_interests: list[str] | None = None
    add_interest: str | None = None
    remove_interest: str | None = None
    excluded_subjects: list[str] | None = None
    subject_weights: dict[str, float] | None = None
    subject_feedback: list[str] | None = None
    complexity: DifficultyLevel | None = None
    preferred_length: PreferredLength | None = None
    language: str | None = None
    personalization_enabled: bool | None = None
    onboarding_completed: bool | None = None


class LearnedTopicItem(BaseModel):
    topic: str
    score: float
    interaction_count: int
    total_active_seconds: float
    is_explicit: bool = False


class PersonalizationSummary(BaseModel):
    personalization_enabled: bool
    interaction_count: int
    learned_topics: list[LearnedTopicItem]
    recent_concepts: list[str]
    short_term_active: bool
    long_term_active: bool
    last_updated_at: str | None = None


class RawInteractionInput(BaseModel):
    event_id: str = Field(min_length=1, max_length=160)
    content_id: str = Field(min_length=1, max_length=160)
    concept_id: str = Field(min_length=1, max_length=160)
    subject: str = Field(default="General", max_length=100)
    event_type: InteractionEventType
    active_ms: float = Field(default=0, ge=0, le=3_600_000)
    estimated_read_seconds: float = Field(default=45, ge=1, le=3600)
    word_count: int = Field(default=50, ge=0, le=50_000)
    scroll_depth: float = Field(default=0, ge=0, le=1)
    is_revisit: bool = False


class InteractionsBatchRequest(BaseModel):
    events: list[RawInteractionInput] = Field(min_length=1, max_length=50)


# ---------------------------------------------------------------------------
# Auth & Session
# ---------------------------------------------------------------------------


class SessionInitRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    initial_interests: list[str] | None = None
    language: str | None = None


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=2, max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=1, max_length=128)


# ---------------------------------------------------------------------------
# Quizzes, Rewards & Character Collection
# ---------------------------------------------------------------------------


class QuizQuestion(BaseModel):
    question_id: str = Field(min_length=1)
    question: str = Field(min_length=8)
    options: list[str] = Field(min_length=4, max_length=4)
    correctAnswer: int = Field(ge=0, le=3)
    explanation: str = Field(min_length=8)
    concept_reference: str = Field(min_length=1)


class QuizPayload(BaseModel):
    quiz_id: str = Field(min_length=1)
    content_id: str = Field(min_length=1)
    topic: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    difficulty: DifficultyLevel
    questions: list[QuizQuestion] = Field(min_length=3, max_length=5)
    takeaway: str = Field(min_length=1)
    generation_model: str = Field(min_length=1)
    created_at: str = Field(min_length=1)


class QuizGenerateRequest(BaseModel):
    content_id: str = Field(min_length=1, max_length=160)
    topic: str = Field(min_length=2, max_length=240)
    subject: str = Field(min_length=2, max_length=100)
    content_text: str = Field(min_length=15, max_length=8000)
    related_concepts: list[str] = Field(default_factory=list, max_length=10)
    difficulty: DifficultyLevel | None = None
    question_count: int = Field(default=4, ge=3, le=5)
    previous_questions: list[str] = Field(default_factory=list, max_length=12)
    attempt_seed: str | None = Field(default=None, max_length=64)


class QuizAnswerEntry(BaseModel):
    question_id: str = Field(min_length=1)
    selected_index: int = Field(ge=0, le=3)
    # Kept optional solely for wire compatibility; server NEVER trusts client correct_index.
    correct_index: int | None = Field(default=None, ge=0, le=3)


class QuizAttemptSubmission(BaseModel):
    submission_id: str = Field(min_length=6, max_length=120)
    quiz_id: str = Field(min_length=1, max_length=120)
    content_id: str = Field(min_length=1, max_length=160)
    topic: str = Field(min_length=1, max_length=240)
    subject: str = Field(min_length=1, max_length=100)
    difficulty: DifficultyLevel
    answers: list[QuizAnswerEntry] = Field(min_length=3, max_length=5)


class QuizRewardMetadata(BaseModel):
    xp_eligible: bool = True
    base_xp_potential: int = Field(default=0, ge=0)
    streak_eligible: bool = True


class QuizAttemptRecord(BaseModel):
    attempt_id: str
    submission_id: str
    user_id: str
    quiz_id: str
    content_id: str
    topic: str
    subject: str
    difficulty: DifficultyLevel
    score: int = Field(ge=0)
    total_questions: int = Field(ge=3, le=5)
    correct_answers: int = Field(ge=0)
    accuracy_percent: int = Field(ge=0, le=100)
    attempt_number: int = Field(ge=1)
    completed_at: str
    reward_metadata: QuizRewardMetadata = Field(default_factory=QuizRewardMetadata)


class QuizHistorySummary(BaseModel):
    total_attempts: int = Field(ge=0)
    average_accuracy: int = Field(ge=0, le=100)
    topics_quizzed: int = Field(ge=0)
    recent_attempts: list[QuizAttemptRecord]


class CoinTransaction(BaseModel):
    tx_id: str
    question_key: str
    quiz_id: str
    question_id: str
    topic: str
    outcome: Literal["correct", "incorrect"]
    delta: int
    applied_delta: int
    balance_after: int = Field(ge=0)
    created_at: str


class CharacterProgressItem(BaseModel):
    id: CharacterId
    name: str
    species: str
    emoji: str
    personality: str
    tagline: str
    unlock_coins: int = Field(ge=0)
    is_default: bool
    unlocked: bool
    selected: bool
    progress_percent: int = Field(ge=0, le=100)
    coins_remaining: int = Field(ge=0)


class UserRewardsSummary(BaseModel):
    coin_balance: int = Field(ge=0)
    lifetime_coins_earned: int = Field(ge=0)
    unlocked_character_ids: list[CharacterId]
    selected_character_id: CharacterId
    characters: list[CharacterProgressItem]
    recent_transactions: list[CoinTransaction]


class QuizSingleAnswerRequest(BaseModel):
    quiz_id: str = Field(min_length=1, max_length=120)
    question_id: str = Field(min_length=1, max_length=120)
    selected_index: int = Field(ge=0, le=3)


class QuizSingleAnswerResponse(BaseModel):
    is_correct: bool
    correct_index: int = Field(ge=0, le=3)
    explanation: str
    concept_reference: str
    coin_delta: int
    applied_delta: int
    already_answered: bool
    newly_unlocked_characters: list[CharacterId]
    rewards: UserRewardsSummary


class CharacterSelectRequest(BaseModel):
    character_id: CharacterId


class SessionResponse(BaseModel):
    user_id: str
    is_new: bool
    is_authenticated: bool
    email: str | None = None
    display_name: str | None = None
    preferences: UserPreferences
    rewards: UserRewardsSummary
