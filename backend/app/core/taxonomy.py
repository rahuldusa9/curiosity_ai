"""Concept taxonomy matching lib/server/store.ts CONCEPT_TAXONOMY."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ConceptNode:
    concept_id: str
    name: str
    subject: str
    description: str
    related_concepts: tuple[str, ...]
    difficulty: str  # beginner | intermediate | advanced


CONCEPT_TAXONOMY: tuple[ConceptNode, ...] = (
    ConceptNode(
        concept_id="virtual_memory",
        name="Virtual Memory",
        subject="Computer Science",
        description="How the MMU and page tables isolate processes using virtual address spaces mapped to physical RAM.",
        related_concepts=("operating_system_scheduling", "cpu_caching", "page_replacement"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="consistent_hashing",
        name="Consistent Hashing",
        subject="Computer Science",
        description="Mapping keys and nodes onto a hash ring to minimize data movement when cluster nodes join or leave.",
        related_concepts=("bloom_filters", "consensus_raft", "distributed_locks"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="bloom_filters",
        name="Bloom Filters",
        subject="Computer Science",
        description="Space-efficient probabilistic bit-array structures that test set membership with zero false negatives.",
        related_concepts=("consistent_hashing", "probabilistic_data_structures"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="gradient_descent",
        name="Gradient Descent",
        subject="Artificial Intelligence",
        description="Iterative first-order optimization that updates parameters opposite the gradient of a differentiable loss surface.",
        related_concepts=("backpropagation", "loss_functions", "learning_rate_scheduling"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="backpropagation",
        name="Backpropagation",
        subject="Artificial Intelligence",
        description="Applying the chain rule in reverse mode across computation graphs to compute parameter gradients efficiently.",
        related_concepts=("gradient_descent", "automatic_differentiation", "attention_mechanism"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="attention_mechanism",
        name="Scaled Dot-Product Attention",
        subject="Artificial Intelligence",
        description="Query-key-value similarity weighting allowing neural networks to dynamically route context across tokens.",
        related_concepts=("backpropagation", "information_entropy", "reinforcement_learning"),
        difficulty="advanced",
    ),
    ConceptNode(
        concept_id="bayes_theorem",
        name="Bayes' Theorem",
        subject="Mathematics",
        description="Updating prior beliefs into posterior probabilities using likelihood ratios as new evidence arrives.",
        related_concepts=("information_entropy", "conditional_independence", "expected_value"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="information_entropy",
        name="Shannon Information Entropy",
        subject="Mathematics",
        description="Quantifying expected surprise and minimum lossless compression length of a probability distribution.",
        related_concepts=("bayes_theorem", "attention_mechanism", "kl_divergence"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="fourier_transform",
        name="The Fourier Transform",
        subject="Mathematics",
        description="Decomposing signals and functions into constituent sinusoidal frequencies for analysis and filtering.",
        related_concepts=("eigenvalues_eigenvectors", "wave_particle_duality"),
        difficulty="advanced",
    ),
    ConceptNode(
        concept_id="opportunity_cost",
        name="Opportunity Cost",
        subject="Economics",
        description="The value of the next best foregone alternative whenever scarce resources or time are committed.",
        related_concepts=("comparative_advantage", "market_equilibrium", "game_theory"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="game_theory",
        name="Nash Equilibrium in Game Theory",
        subject="Economics",
        description="Strategic stability where no rational player can improve their payoff by unilaterally changing strategy.",
        related_concepts=("opportunity_cost", "prisoners_dilemma", "mechanism_design"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="cognitive_dissonance",
        name="Cognitive Dissonance",
        subject="Psychology",
        description="Mental discomfort from holding contradictory beliefs and behaviors, motivating rationalization or belief change.",
        related_concepts=("confirmation_bias", "human_memory_formation"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="prospect_theory",
        name="Prospect Theory & Loss Aversion",
        subject="Psychology",
        description="Why humans evaluate outcomes relative to a reference point and weigh losses roughly twice as heavily as gains.",
        related_concepts=("opportunity_cost", "game_theory", "cognitive_dissonance"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="printing_press_reformation",
        name="Movable Type & Information Cascades",
        subject="History",
        description="How Gutenberg's press collapsed replication costs and accelerated scientific and religious transformation in Europe.",
        related_concepts=("roman_political_institutions", "industrial_revolution_energy"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="bretton_woods_system",
        name="The Bretton Woods Monetary Order",
        subject="History",
        description="Post-1944 fixed exchange rates anchored to gold-convertible dollars, and why the Triffin dilemma ended it in 1971.",
        related_concepts=("monetary_policy", "comparative_advantage"),
        difficulty="advanced",
    ),
    ConceptNode(
        concept_id="quantum_entanglement",
        name="Quantum Entanglement",
        subject="Physics",
        description="Non-factorizable composite quantum states exhibiting correlations stronger than any local hidden-variable theory.",
        related_concepts=("special_relativity", "second_law_thermodynamics"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="special_relativity",
        name="Special Relativity & Time Dilation",
        subject="Physics",
        description="Why the invariance of light speed forces space and time intervals to mix across inertial reference frames.",
        related_concepts=("quantum_entanglement", "noethers_theorem"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="second_law_thermodynamics",
        name="Entropy & the Second Law",
        subject="Physics",
        description="Statistical emergence of irreversible macroscopic directionality from time-reversible microscopic dynamics.",
        related_concepts=("information_entropy", "quantum_entanglement"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="crispr_gene_editing",
        name="CRISPR-Cas9 Adaptive Immunity",
        subject="Biology",
        description="How bacterial RNA-guided nucleases recognize viral sequences and became programmable genome-editing tools.",
        related_concepts=("protein_folding", "natural_selection_drift"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="atp_chemiosmosis",
        name="Cellular Respiration & Chemiosmosis",
        subject="Biology",
        description="Using proton electrochemical gradients across mitochondrial membranes to drive ATP synthase molecular turbines.",
        related_concepts=("second_law_thermodynamics", "crispr_gene_editing"),
        difficulty="intermediate",
    ),
    ConceptNode(
        concept_id="falsificationism",
        name="Popperian Falsificationism",
        subject="Philosophy",
        description="Distinguishing empirical science from unfalsifiable claims through risky, testable predictions.",
        related_concepts=("bayes_theorem", "cognitive_dissonance"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="veil_of_ignorance",
        name="Rawls' Veil of Ignorance",
        subject="Philosophy",
        description="A thought experiment for designing fair social institutions without knowing one's eventual place in society.",
        related_concepts=("game_theory", "roman_political_institutions"),
        difficulty="beginner",
    ),
    ConceptNode(
        concept_id="network_effects_moats",
        name="Network Effects & Switching Costs",
        subject="Business",
        description="When each marginal participant increases platform utility—and where congestion or multi-homing erodes the moat.",
        related_concepts=("market_equilibrium", "game_theory"),
        difficulty="beginner",
    ),
)

AVAILABLE_SUBJECTS: list[str] = sorted({c.subject for c in CONCEPT_TAXONOMY})

SUBJECT_PALETTE_MAP: dict[str, str] = {
    "artificial intelligence": "indigo_lavender",
    "computer science": "graphite_cyan",
    "mathematics": "ivory_forest",
    "economics": "deep_teal_mint",
    "psychology": "burgundy_cream",
    "history": "amber_umber",
    "physics": "midnight_navy",
    "biology": "sage_forest",
    "philosophy": "burgundy_cream",
    "business": "deep_teal_mint",
}


def resolve_palette_for_subject(subject: str) -> str:
    lower = (subject or "").strip().lower()
    for key, palette in SUBJECT_PALETTE_MAP.items():
        if key in lower:
            return palette
    return "indigo_lavender"
