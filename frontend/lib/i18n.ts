"use client";

import type { SupportedLanguage } from "@/lib/server/knowledge-facts";

export type AppLanguage = SupportedLanguage;

export const APP_LANGUAGE_OPTIONS: Array<{ code: AppLanguage; label: string; nativeLabel: string; bcp47: string }> = [
  { code: "en", label: "English", nativeLabel: "English", bcp47: "en-US" },
  { code: "es", label: "Spanish", nativeLabel: "Español", bcp47: "es-ES" },
  { code: "fr", label: "French", nativeLabel: "Français", bcp47: "fr-FR" },
  { code: "de", label: "German", nativeLabel: "Deutsch", bcp47: "de-DE" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", bcp47: "hi-IN" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語", bcp47: "ja-JP" },
];

export function normalizeLang(raw?: string | null): AppLanguage {
  const clean = String(raw || "en").trim().toLowerCase().slice(0, 2);
  if (clean === "es" || clean === "fr" || clean === "de" || clean === "hi" || clean === "ja") {
    return clean;
  }
  return "en";
}

export function getBcp47ForLang(raw?: string | null): string {
  const lang = normalizeLang(raw);
  return APP_LANGUAGE_OPTIONS.find((l) => l.code === lang)?.bcp47 || "en-US";
}

export interface UIStrings {
  nav: {
    home: string;
    discover: string;
    knowledge: string;
    personalize: string;
    signIn: string;
    account: string;
    fullscreen: string;
    exitFullscreen: string;
  };
  loading: {
    openingSpace: string;
    restoringSession: string;
    loadingCuriosity: string;
    loadingPreferences: string;
  };
  home: {
    searchPlaceholder: string;
    searchButton: string;
    loading: string;
    buildingFlashCards: string;
    previousSearches: string;
    searchForQuery: (q: string) => string;
    openFlashCards: string;
    exploreMore: string;
    enterTopicError: string;
    clearSearch: string;
  };
  knowledge: {
    studioLabel: string;
    title: string;
    subtitle: string;
    inputPlaceholder: string;
    generate: string;
    composing: string;
    tryLabel: string;
    suggestedTopics: string[];
    buildingSequence: string;
    yourGeneratedTopics: string;
    tenPageGuides: string;
    resumeSequence: string;
    back: string;
    topics: string;
    pageOf: (n: number, total: number) => string;
    previousPage: string;
    nextPage: string;
  };
  discover: {
    curatingFive: string;
    preparingTitle: string;
    preparingSubtitle: string;
    feedUnavailable: string;
    retry: string;
    nothingQueued: string;
    readyTitle: string;
    readySubtitle: string;
    loadDiscover: string;
    minRead: (m: number) => string;
    connectedIdeas: string;
    loadingMore: string;
    curatingNextFive: string;
    previousConcept: string;
    nextConcept: string;
  };
  personalize: {
    readingProfile: string;
    title: string;
    subtitle: string;
    accountTitle: string;
    accountSignedInDesc: string;
    accountSignedOutDesc: string;
    signOut: string;
    fullLogin: string;
    registrationPage: string;
    signIn: string;
    createAccount: string;
    yourName: string;
    emailAddress: string;
    password: string;
    passwordHint: string;
    pleaseWait: string;
    saveAndRegister: string;
    explicitTitle: string;
    explicitSubtitle: string;
    openDiscoverFeed: string;
    chooseTopics: string;
    selectedInterests: (n: number) => string;
    emptyInterestsHint: string;
    customPlaceholder: string;
    add: string;
    frequencyTitle: string;
    frequencySubtitle: string;
    less: string;
    neutral: string;
    more: string;
    complexity: string;
    explanationLength: string;
    language: string;
    learnedTitle: string;
    recordedEvents: (n: number) => string;
    noSignalsYet: string;
    explicitTag: string;
    signalLabel: string;
    interactionsMeta: (count: number, secs: number) => string;
    quizRecallTitle: string;
    completedCount: (n: number) => string;
    avgAccuracy: (pct: number) => string;
    noQuizYet: string;
    completedLabel: string;
    privacyTitle: string;
    behaviouralTitle: string;
    behaviouralDesc: string;
    resetLearned: string;
    deleteAll: string;
    addedMsg: (item: string) => string;
    removedMsg: (item: string) => string;
    langSwitchedMsg: (label: string) => string;
    resetDoneMsg: string;
    deleteDoneMsg: string;
  };
  quiz: {
    completeBanner: string;
    completed: string;
    letsGo: string;
    maybeLater: string;
    hearCurio: string;
    dialogueLines: (topic: string, subject: string) => string[];
    voiceOn: string;
    soundOff: string;
    thinkingQuestions: string;
    preparingQuiz: string;
    preparingDesc: (difficulty: string) => string;
    alreadyCompletedLabel: string;
    alreadyFinishedTitle: string;
    alreadyFinishedBody: (score: number, total: number, accuracy: number) => string;
    quizUnavailable: string;
    oopsTitle: string;
    retry: string;
    backToHome: string;
    backToKnowledge: string;
    questionOf: (n: number, total: number) => string;
    focusLabel: string;
    pickOptionHint: string;
    readyHint: string;
    checkAnswer: string;
    nextQuestion: string;
    seeResults: string;
    correct: string;
    incorrect: string;
    missed: string;
    correctWellDone: string;
    notQuiteWhy: string;
    quizComplete: string;
    scoreLabel: string;
    accuracyLabel: string;
    keyTakeaway: string;
    savingAttempt: string;
    savedProfile: string;
    questionBreakdown: string;
    yourChoice: string;
    correctAnswer: string;
    lockedInLine: string;
    thinkingFirstLine: string;
    thinkingNextLine: string;
    correctQuips: string[];
    incorrectQuips: string[];
    perfPerfect: string;
    perfGood: string;
    perfKeepGoing: string;
    resultQuipPerfect: string;
    resultQuipGood: string;
    resultQuipKeepGoing: string;
  };
  subjects: Record<string, string>;
  complexityLabels: Record<"beginner" | "intermediate" | "advanced", string>;
  lengthLabels: Record<"concise" | "balanced" | "deep", string>;
}

const EN_STRINGS: UIStrings = {
  nav: {
    home: "Home",
    discover: "Discover",
    knowledge: "Knowledge",
    personalize: "Personalize",
    signIn: "Sign in",
    account: "Account",
    fullscreen: "Enter fullscreen reading mode",
    exitFullscreen: "Exit fullscreen",
  },
  loading: {
    openingSpace: "Opening your reading space",
    restoringSession: "Restoring your session and personalized preferences.",
    loadingCuriosity: "Loading Curiosity...",
    loadingPreferences: "Loading preferences...",
  },
  home: {
    searchPlaceholder: "Search any topic or question...",
    searchButton: "Search",
    loading: "Loading...",
    buildingFlashCards: "Building your 10 flash cards...",
    previousSearches: "Previous searches",
    searchForQuery: (q) => `Search "${q}"`,
    openFlashCards: "Open 10 flash cards",
    exploreMore: "Explore more",
    enterTopicError: "Enter a topic or question to explore.",
    clearSearch: "Clear search",
  },
  knowledge: {
    studioLabel: "Deep Exploration Studio",
    title: "What do you want to learn?",
    subtitle:
      "Enter any concept, mechanism, or historical turning point to compose a dedicated ten-page interactive magazine sequence.",
    inputPlaceholder: "e.g. How does backpropagation work?",
    generate: "Generate",
    composing: "Composing...",
    tryLabel: "Try:",
    suggestedTopics: [
      "How does backpropagation work?",
      "Why does time tick slower in orbit?",
      "Bayes' theorem and medical testing",
      "How the printing press reshaped Europe",
    ],
    buildingSequence: "Building your 10-page sequence...",
    yourGeneratedTopics: "Your generated topics",
    tenPageGuides: "Ten-page guides",
    resumeSequence: "Resume open sequence",
    back: "Back",
    topics: "Topics",
    pageOf: (n, total) => `Page ${n} of ${total}`,
    previousPage: "Previous page",
    nextPage: "Next page",
  },
  discover: {
    curatingFive: "Curating five fresh ideas",
    preparingTitle: "Preparing your Discover stream",
    preparingSubtitle:
      "Balancing your chosen subjects, complexity preference, and reading history.",
    feedUnavailable: "Feed unavailable",
    retry: "Retry",
    nothingQueued: "Nothing queued yet",
    readyTitle: "Ready for fresh discoveries",
    readySubtitle: "Tap below to fetch a tailored batch of everyday explanations.",
    loadDiscover: "Load Discover",
    minRead: (m) => `~${m} min read`,
    connectedIdeas: "Connected ideas:",
    loadingMore: "Loading more concepts...",
    curatingNextFive: "Curating next five concepts",
    previousConcept: "Previous concept",
    nextConcept: "Next concept",
  },
  personalize: {
    readingProfile: "Reading Profile",
    title: "Personalize Curiosity",
    subtitle: "Shape what concepts appear in Discover and how explanations are structured.",
    accountTitle: "Account & Profile Sync",
    accountSignedInDesc:
      "Your learned interests, reading history, and saved topics stay isolated to this account.",
    accountSignedOutDesc:
      "Sign in or create an account so each person has their own separately trained Curiosity profile.",
    signOut: "Sign out",
    fullLogin: "Full login page",
    registrationPage: "Registration page",
    signIn: "Sign in",
    createAccount: "Create account",
    yourName: "Your name",
    emailAddress: "Email address",
    password: "Password",
    passwordHint: "Password (8+ chars)",
    pleaseWait: "Please wait...",
    saveAndRegister: "Save current profile & register",
    explicitTitle: "Explicit Interests",
    explicitSubtitle:
      "Choose core topics or add custom subjects anytime—even before signing in.",
    openDiscoverFeed: "Open Discover feed",
    chooseTopics: "Choose topics",
    selectedInterests: (n) => `Selected interests (${n})`,
    emptyInterestsHint: "Pick any topic above or add your own custom subject below.",
    customPlaceholder: "Add custom interest (e.g. Game Theory, Fashion)",
    add: "Add",
    frequencyTitle: "Subject Frequency",
    frequencySubtitle: "Request more or less from core subjects without removing them entirely.",
    less: "less",
    neutral: "neutral",
    more: "more",
    complexity: "Complexity",
    explanationLength: "Explanation Length",
    language: "Language",
    learnedTitle: "Automatically Learned Interests",
    recordedEvents: (n) => `${n} recorded events`,
    noSignalsYet:
      "No behavioural signals recorded yet. As you read concepts in Discover or explore topics in Knowledge, real subject engagement signals appear here.",
    explicitTag: "· Explicit interest",
    signalLabel: "signal",
    interactionsMeta: (count, secs) => `${count} interactions · ${secs}s active reading`,
    quizRecallTitle: "Quick Quiz Recall",
    completedCount: (n) => `${n} completed`,
    avgAccuracy: (pct) => ` · ${pct}% avg accuracy`,
    noQuizYet:
      "Complete a quick quiz after finishing the 10 flash cards in Knowledge to track recall and accuracy here.",
    completedLabel: "Completed",
    privacyTitle: "Privacy & Controls",
    behaviouralTitle: "Behavioural personalization",
    behaviouralDesc:
      "Adapt Discover recommendations from active reading duration and scroll depth.",
    resetLearned: "Reset learned interests",
    deleteAll: "Delete stored history & data",
    addedMsg: (item) => `Added "${item}".`,
    removedMsg: (item) => `Removed "${item}".`,
    langSwitchedMsg: (label) =>
      `Language switched to ${label}. Fresh topics and Discover cards will load in ${label}.`,
    resetDoneMsg: "Learned interests profile has been reset.",
    deleteDoneMsg: "All stored reading history and session data were deleted.",
  },
  quiz: {
    completeBanner: "Curio's quiz complete!",
    completed: "Completed",
    letsGo: "Let's Go!",
    maybeLater: "Maybe Later",
    hearCurio: "Hear Curio read this aloud",
    dialogueLines: (shortTopic, subject) => [
      `Ooh, that was interesting! Wanna see how much you remember about ${shortTopic}?`,
      `Wait—that ${subject} idea was so neat! Ready for a quick ${subject.toLowerCase()} brain tickle?`,
      `Ooh, "${shortTopic}" is full of cool insights! Wanna try a playful quick quiz?`,
    ],
    voiceOn: "Curio voice on",
    soundOff: "Sound off",
    thinkingQuestions: "Curio is thinking up questions...",
    preparingQuiz: "Preparing your quick quiz",
    preparingDesc: (d) => `Crafting fun ${d} questions directly from what you just read.`,
    alreadyCompletedLabel: "Quiz already completed",
    alreadyFinishedTitle: "You already finished this quiz!",
    alreadyFinishedBody: (score, total, acc) =>
      `Your recorded score is ${score}/${total} (${acc}% accuracy). Each topic has one quiz attempt.`,
    quizUnavailable: "Quiz unavailable",
    oopsTitle: "Oops! Curio hit a tiny snag",
    retry: "Retry",
    backToHome: "Back to Home",
    backToKnowledge: "Back to Knowledge",
    questionOf: (n, total) => `Question ${n} of ${total}`,
    focusLabel: "Focus:",
    pickOptionHint: "Pick an option to test your hunch.",
    readyHint: "Ready when you are!",
    checkAnswer: "Check Answer",
    nextQuestion: "Next Question",
    seeResults: "See Results",
    correct: "Correct",
    incorrect: "Incorrect",
    missed: "Missed",
    correctWellDone: "Correct! Well done.",
    notQuiteWhy: "Not quite — here's why:",
    quizComplete: "Quiz Complete",
    scoreLabel: "Score",
    accuracyLabel: "Accuracy",
    keyTakeaway: "Key takeaway",
    savingAttempt: "Saving quiz attempt to your session...",
    savedProfile: "Saved to your reading profile.",
    questionBreakdown: "Question breakdown",
    yourChoice: "Your choice:",
    correctAnswer: "Correct answer:",
    lockedInLine: "Ooh, locked in! Ready to check your answer?",
    thinkingFirstLine: "Hmm... which answer sounds right to you?",
    thinkingNextLine: "Let's see! What do you think about this one?",
    correctQuips: [
      "Yay! You nailed it!",
      "Ooh, spot on! That was awesome!",
      "Woohoo! Your memory is sharp!",
    ],
    incorrectQuips: [
      "Ooh, close! Let's see why together!",
      "Tricky one! Here's the neat explanation.",
      "No worries at all—let's peek at why!",
    ],
    perfPerfect: "Brilliant! You've mastered this topic!",
    perfGood: "Nice work! You're getting the hang of it.",
    perfKeepGoing: "Every question is a chance to learn something new. Keep exploring!",
    resultQuipPerfect: "Woohoo! Perfect score! Look at that curiosity superpower!",
    resultQuipGood: "Yay, awesome job! That knowledge really stuck with you!",
    resultQuipKeepGoing: "Great effort exploring this topic! Check the breakdown above anytime.",
  },
  subjects: {
    "Artificial Intelligence": "Artificial Intelligence",
    "Computer Science": "Computer Science",
    Mathematics: "Mathematics",
    Economics: "Economics",
    Psychology: "Psychology",
    History: "History",
    Physics: "Physics",
    Biology: "Biology",
    Philosophy: "Philosophy",
    Business: "Business",
    Interdisciplinary: "Interdisciplinary",
    "General Knowledge": "General Knowledge",
    "Politics & Society": "Politics & Society",
    "Arts & Culture": "Arts & Culture",
  },
  complexityLabels: {
    beginner: "beginner",
    intermediate: "intermediate",
    advanced: "advanced",
  },
  lengthLabels: {
    concise: "concise",
    balanced: "balanced",
    deep: "deep",
  },
};

const ES_STRINGS: UIStrings = {
  nav: {
    home: "Inicio",
    discover: "Descubrir",
    knowledge: "Saber",
    personalize: "Personalizar",
    signIn: "Iniciar sesión",
    account: "Cuenta",
    fullscreen: "Pantalla completa",
    exitFullscreen: "Salir de pantalla completa",
  },
  loading: {
    openingSpace: "Abriendo tu espacio de lectura",
    restoringSession: "Restaurando tu sesión y preferencias.",
    loadingCuriosity: "Cargando Curiosity...",
    loadingPreferences: "Cargando preferencias...",
  },
  home: {
    searchPlaceholder: "Busca cualquier tema o pregunta...",
    searchButton: "Buscar",
    loading: "Cargando...",
    buildingFlashCards: "Creando tus 10 tarjetas...",
    previousSearches: "Búsquedas anteriores",
    searchForQuery: (q) => `Buscar "${q}"`,
    openFlashCards: "Abrir 10 tarjetas",
    exploreMore: "Explorar más",
    enterTopicError: "Escribe un tema o pregunta para explorar.",
    clearSearch: "Limpiar búsqueda",
  },
  knowledge: {
    studioLabel: "Estudio de Exploración Profunda",
    title: "¿Qué quieres aprender?",
    subtitle:
      "Escribe cualquier concepto o hecho histórico para crear una guía interactiva de diez tarjetas.",
    inputPlaceholder: "ej. ¿Cómo se forman los agujeros negros?",
    generate: "Generar",
    composing: "Creando...",
    tryLabel: "Prueba:",
    suggestedTopics: [
      "¿Cómo se forman los agujeros negros?",
      "Teoría de juegos",
      "Teorema de Bayes",
      "Cómo la imprenta cambió la historia",
    ],
    buildingSequence: "Construyendo tu secuencia de 10 páginas...",
    yourGeneratedTopics: "Tus temas generados",
    tenPageGuides: "Guías de diez páginas",
    resumeSequence: "Continuar guía abierta",
    back: "Volver",
    topics: "Temas",
    pageOf: (n, total) => `Página ${n} de ${total}`,
    previousPage: "Página anterior",
    nextPage: "Página siguiente",
  },
  discover: {
    curatingFive: "Seleccionando cinco ideas nuevas",
    preparingTitle: "Preparando tu flujo de Descubrir",
    preparingSubtitle: "Equilibrando tus temas elegidos, nivel y lecturas recientes.",
    feedUnavailable: "Flujo no disponible",
    retry: "Reintentar",
    nothingQueued: "Nada en cola todavía",
    readyTitle: "Listo para nuevos descubrimientos",
    readySubtitle: "Toca abajo para cargar una selección personalizada.",
    loadDiscover: "Cargar Descubrir",
    minRead: (m) => `~${m} min de lectura`,
    connectedIdeas: "Ideas conectadas:",
    loadingMore: "Cargando más conceptos...",
    curatingNextFive: "Preparando los siguientes cinco conceptos",
    previousConcept: "Concepto anterior",
    nextConcept: "Siguiente concepto",
  },
  personalize: {
    readingProfile: "Perfil de lectura",
    title: "Personaliza Curiosity",
    subtitle: "Define qué temas aparecen en Descubrir y cómo se explican.",
    accountTitle: "Cuenta y sincronización",
    accountSignedInDesc: "Tus intereses aprendidos y lecturas se guardan en esta cuenta.",
    accountSignedOutDesc:
      "Inicia sesión o crea una cuenta para guardar tu propio perfil personalizado.",
    signOut: "Cerrar sesión",
    fullLogin: "Página de inicio de sesión",
    registrationPage: "Página de registro",
    signIn: "Iniciar sesión",
    createAccount: "Crear cuenta",
    yourName: "Tu nombre",
    emailAddress: "Correo electrónico",
    password: "Contraseña",
    passwordHint: "Contraseña (8+ caracteres)",
    pleaseWait: "Espera...",
    saveAndRegister: "Guardar perfil y registrarse",
    explicitTitle: "Intereses explícitos",
    explicitSubtitle: "Elige temas o añade tus propios intereses, incluso sin iniciar sesión.",
    openDiscoverFeed: "Abrir Descubrir",
    chooseTopics: "Elegir temas",
    selectedInterests: (n) => `Intereses seleccionados (${n})`,
    emptyInterestsHint: "Elige un tema arriba o añade uno personalizado abajo.",
    customPlaceholder: "Añadir interés personalizado (ej. Teoría de juegos)",
    add: "Añadir",
    frequencyTitle: "Frecuencia de temas",
    frequencySubtitle: "Pide más o menos contenido de cada materia sin eliminarla.",
    less: "menos",
    neutral: "normal",
    more: "más",
    complexity: "Complejidad",
    explanationLength: "Longitud de explicación",
    language: "Idioma",
    learnedTitle: "Intereses aprendidos automáticamente",
    recordedEvents: (n) => `${n} eventos registrados`,
    noSignalsYet:
      "Aún no hay señales registradas. Al leer en Descubrir o explorar en Saber, aparecerán aquí.",
    explicitTag: "· Interés explícito",
    signalLabel: "señal",
    interactionsMeta: (count, secs) => `${count} interacciones · ${secs}s de lectura activa`,
    quizRecallTitle: "Historial de cuestionarios",
    completedCount: (n) => `${n} completados`,
    avgAccuracy: (pct) => ` · ${pct}% precisión media`,
    noQuizYet: "Completa un cuestionario tras las 10 tarjetas para seguir tu progreso aquí.",
    completedLabel: "Completado",
    privacyTitle: "Privacidad y controles",
    behaviouralTitle: "Personalización por comportamiento",
    behaviouralDesc: "Adapta Descubrir según tu tiempo de lectura y desplazamiento.",
    resetLearned: "Restablecer intereses aprendidos",
    deleteAll: "Eliminar historial y datos",
    addedMsg: (item) => `Añadido "${item}".`,
    removedMsg: (item) => `Eliminado "${item}".`,
    langSwitchedMsg: (label) => `Idioma cambiado a ${label}. Todo el contenido se cargará en ${label}.`,
    resetDoneMsg: "El perfil de intereses aprendidos se ha restablecido.",
    deleteDoneMsg: "Se eliminaron todos los datos e historial guardados.",
  },
  quiz: {
    completeBanner: "¡Cuestionario de Curio completado!",
    completed: "Completado",
    letsGo: "¡Vamos!",
    maybeLater: "Luego",
    hearCurio: "Escuchar a Curio",
    dialogueLines: (shortTopic, subject) => [
      `¡Qué interesante! ¿Quieres ver cuánto recuerdas de ${shortTopic}?`,
      `¡Ese tema de ${subject} estuvo genial! ¿Probamos un reto rápido?`,
      `¡"${shortTopic}" tiene datos increíbles! ¿Jugamos un mini cuestionario?`,
    ],
    voiceOn: "Voz de Curio activa",
    soundOff: "Sonido apagado",
    thinkingQuestions: "Curio está preparando preguntas...",
    preparingQuiz: "Preparando tu cuestionario",
    preparingDesc: (d) => `Creando preguntas de nivel ${d} basadas en lo que acabas de leer.`,
    alreadyCompletedLabel: "Cuestionario completado",
    alreadyFinishedTitle: "¡Ya terminaste este cuestionario!",
    alreadyFinishedBody: (score, total, acc) =>
      `Tu puntuación fue ${score}/${total} (${acc}% de precisión). Solo hay un intento por tema.`,
    quizUnavailable: "Cuestionario no disponible",
    oopsTitle: "¡Ups! Curio tuvo un pequeño tropiezo",
    retry: "Reintentar",
    backToHome: "Volver al inicio",
    backToKnowledge: "Volver a Saber",
    questionOf: (n, total) => `Pregunta ${n} de ${total}`,
    focusLabel: "Enfoque:",
    pickOptionHint: "Elige una opción para probar tu intuición.",
    readyHint: "¡Listo cuando quieras!",
    checkAnswer: "Comprobar",
    nextQuestion: "Siguiente pregunta",
    seeResults: "Ver resultados",
    correct: "Correcto",
    incorrect: "Incorrecto",
    missed: "Fallada",
    correctWellDone: "¡Correcto! Muy bien.",
    notQuiteWhy: "Casi — aquí está el porqué:",
    quizComplete: "Cuestionario completo",
    scoreLabel: "Puntos",
    accuracyLabel: "Precisión",
    keyTakeaway: "Idea clave",
    savingAttempt: "Guardando resultado...",
    savedProfile: "Guardado en tu perfil.",
    questionBreakdown: "Resumen de preguntas",
    yourChoice: "Tu elección:",
    correctAnswer: "Respuesta correcta:",
    lockedInLine: "¡Listo! ¿Comprobamos tu respuesta?",
    thinkingFirstLine: "Mmm... ¿qué respuesta te parece correcta?",
    thinkingNextLine: "¡A ver! ¿Qué opinas de esta?",
    correctQuips: ["¡Genial! ¡Acertaste!", "¡Exacto! ¡Increíble!", "¡Qué buena memoria!"],
    incorrectQuips: [
      "¡Casi! Veamos la explicación juntos.",
      "¡Era difícil! Aquí va el dato real.",
      "¡No pasa nada! Miremos por qué.",
    ],
    perfPerfect: "¡Brillante! ¡Dominas este tema!",
    perfGood: "¡Buen trabajo! Lo entendiste muy bien.",
    perfKeepGoing: "Cada pregunta ayuda a aprender algo nuevo. ¡Sigue explorando!",
    resultQuipPerfect: "¡Puntuación perfecta! ¡Tu curiosidad es un superpoder!",
    resultQuipGood: "¡Excelente trabajo! Esos datos se te quedaron muy bien.",
    resultQuipKeepGoing: "¡Gran esfuerzo explorando este tema! Revisa el resumen arriba.",
  },
  subjects: {
    "Artificial Intelligence": "Inteligencia Artificial",
    "Computer Science": "Informática",
    Mathematics: "Matemáticas",
    Economics: "Economía",
    Psychology: "Psicología",
    History: "Historia",
    Physics: "Física",
    Biology: "Biología",
    Philosophy: "Filosofía",
    Business: "Negocios",
    Interdisciplinary: "Interdisciplinario",
    "General Knowledge": "Cultura General",
    "Politics & Society": "Política y Sociedad",
    "Arts & Culture": "Arte y Cultura",
  },
  complexityLabels: {
    beginner: "principiante",
    intermediate: "intermedio",
    advanced: "avanzado",
  },
  lengthLabels: {
    concise: "conciso",
    balanced: "equilibrado",
    deep: "profundo",
  },
};

const FR_STRINGS: UIStrings = {
  nav: {
    home: "Accueil",
    discover: "Découvrir",
    knowledge: "Savoir",
    personalize: "Personnaliser",
    signIn: "Connexion",
    account: "Compte",
    fullscreen: "Plein écran",
    exitFullscreen: "Quitter le plein écran",
  },
  loading: {
    openingSpace: "Ouverture de votre espace",
    restoringSession: "Restauration de votre session et de vos préférences.",
    loadingCuriosity: "Chargement de Curiosity...",
    loadingPreferences: "Chargement des préférences...",
  },
  home: {
    searchPlaceholder: "Rechercher un sujet ou une question...",
    searchButton: "Rechercher",
    loading: "Chargement...",
    buildingFlashCards: "Création de vos 10 fiches...",
    previousSearches: "Recherches précédentes",
    searchForQuery: (q) => `Rechercher « ${q} »`,
    openFlashCards: "Ouvrir 10 fiches",
    exploreMore: "Explorer plus",
    enterTopicError: "Entrez un sujet ou une question à explorer.",
    clearSearch: "Effacer la recherche",
  },
  knowledge: {
    studioLabel: "Studio d'exploration",
    title: "Que voulez-vous apprendre ?",
    subtitle:
      "Entrez n'importe quel concept ou événement historique pour créer une série interactive de dix fiches.",
    inputPlaceholder: "ex. Comment se forment les trous noirs ?",
    generate: "Générer",
    composing: "Création...",
    tryLabel: "Essayez :",
    suggestedTopics: [
      "Trou noir",
      "Théorie des jeux",
      "Théorème de Bayes",
      "Imprimerie",
    ],
    buildingSequence: "Création de votre série de 10 pages...",
    yourGeneratedTopics: "Vos sujets générés",
    tenPageGuides: "Guides en dix pages",
    resumeSequence: "Reprendre la série ouverte",
    back: "Retour",
    topics: "Sujets",
    pageOf: (n, total) => `Page ${n} sur ${total}`,
    previousPage: "Page précédente",
    nextPage: "Page suivante",
  },
  discover: {
    curatingFive: "Sélection de cinq nouvelles idées",
    preparingTitle: "Préparation de votre flux Découvrir",
    preparingSubtitle: "Équilibre entre vos thèmes choisis, votre niveau et vos lectures.",
    feedUnavailable: "Flux indisponible",
    retry: "Réessayer",
    nothingQueued: "Rien en attente",
    readyTitle: "Prêt pour de nouvelles découvertes",
    readySubtitle: "Touchez ci-dessous pour charger des explications variées.",
    loadDiscover: "Charger Découvrir",
    minRead: (m) => `~${m} min de lecture`,
    connectedIdeas: "Idées liées :",
    loadingMore: "Chargement d'autres concepts...",
    curatingNextFive: "Sélection des cinq prochains concepts",
    previousConcept: "Concept précédent",
    nextConcept: "Concept suivant",
  },
  personalize: {
    readingProfile: "Profil de lecture",
    title: "Personnaliser Curiosity",
    subtitle: "Choisissez les sujets affichés dans Découvrir et le style des explications.",
    accountTitle: "Compte et synchronisation",
    accountSignedInDesc: "Vos intérêts et lectures sont enregistrés sur ce compte.",
    accountSignedOutDesc:
      "Connectez-vous ou créez un compte pour sauvegarder votre profil personnalisé.",
    signOut: "Déconnexion",
    fullLogin: "Page de connexion",
    registrationPage: "Inscription",
    signIn: "Connexion",
    createAccount: "Créer un compte",
    yourName: "Votre nom",
    emailAddress: "Adresse e-mail",
    password: "Mot de passe",
    passwordHint: "Mot de passe (8+ caractères)",
    pleaseWait: "Patientez...",
    saveAndRegister: "Sauvegarder et s'inscrire",
    explicitTitle: "Intérêts explicites",
    explicitSubtitle: "Choisissez ou ajoutez vos sujets même sans être connecté.",
    openDiscoverFeed: "Ouvrir Découvrir",
    chooseTopics: "Choisir des thèmes",
    selectedInterests: (n) => `Intérêts sélectionnés (${n})`,
    emptyInterestsHint: "Sélectionnez un thème ci-dessus ou ajoutez le vôtre ci-dessous.",
    customPlaceholder: "Ajouter un intérêt (ex. Théorie des jeux)",
    add: "Ajouter",
    frequencyTitle: "Fréquence des sujets",
    frequencySubtitle: "Demandez plus ou moins de contenu par matière sans la supprimer.",
    less: "moins",
    neutral: "neutre",
    more: "plus",
    complexity: "Complexité",
    explanationLength: "Longueur des explications",
    language: "Langue",
    learnedTitle: "Intérêts appris automatiquement",
    recordedEvents: (n) => `${n} événements enregistrés`,
    noSignalsYet:
      "Aucun signal enregistré pour l'instant. Lisez dans Découvrir ou Savoir pour les voir ici.",
    explicitTag: "· Intérêt explicite",
    signalLabel: "signal",
    interactionsMeta: (count, secs) => `${count} interactions · ${secs}s de lecture active`,
    quizRecallTitle: "Historique des quiz",
    completedCount: (n) => `${n} terminés`,
    avgAccuracy: (pct) => ` · ${pct}% de réussite`,
    noQuizYet: "Terminez un quiz après les 10 fiches pour suivre vos résultats ici.",
    completedLabel: "Terminé",
    privacyTitle: "Confidentialité et contrôles",
    behaviouralTitle: "Personnalisation comportementale",
    behaviouralDesc: "Adapte Découvrir selon votre temps de lecture et votre défilement.",
    resetLearned: "Réinitialiser les intérêts appris",
    deleteAll: "Supprimer l'historique et les données",
    addedMsg: (item) => `Ajouté : « ${item} ».`,
    removedMsg: (item) => `Supprimé : « ${item} ».`,
    langSwitchedMsg: (label) => `Langue passée en ${label}. Le contenu se chargera en ${label}.`,
    resetDoneMsg: "Le profil d'intérêts appris a été réinitialisé.",
    deleteDoneMsg: "Toutes les données et l'historique ont été supprimés.",
  },
  quiz: {
    completeBanner: "Quiz de Curio terminé !",
    completed: "Terminé",
    letsGo: "C'est parti !",
    maybeLater: "Plus tard",
    hearCurio: "Écouter Curio",
    dialogueLines: (shortTopic, subject) => [
      `Oh, c'était passionnant ! On teste ce que vous avez retenu de ${shortTopic} ?`,
      `Ce concept de ${subject} est fascinant ! Prêt pour un petit quiz ?`,
      `« ${shortTopic} » regorge d'idées ! On essaie un mini quiz ?`,
    ],
    voiceOn: "Voix de Curio active",
    soundOff: "Son coupé",
    thinkingQuestions: "Curio prépare vos questions...",
    preparingQuiz: "Préparation du quiz",
    preparingDesc: (d) => `Création de questions de niveau ${d} d'après votre lecture.`,
    alreadyCompletedLabel: "Quiz déjà terminé",
    alreadyFinishedTitle: "Vous avez déjà terminé ce quiz !",
    alreadyFinishedBody: (score, total, acc) =>
      `Votre score enregistré est ${score}/${total} (${acc}%). Une seule tentative par sujet.`,
    quizUnavailable: "Quiz indisponible",
    oopsTitle: "Oups ! Petit souci technique",
    retry: "Réessayer",
    backToHome: "Retour à l'accueil",
    backToKnowledge: "Retour à Savoir",
    questionOf: (n, total) => `Question ${n} sur ${total}`,
    focusLabel: "Sujet :",
    pickOptionHint: "Choisissez une réponse pour tester votre intuition.",
    readyHint: "Prêt quand vous voulez !",
    checkAnswer: "Vérifier",
    nextQuestion: "Question suivante",
    seeResults: "Voir les résultats",
    correct: "Correct",
    incorrect: "Incorrect",
    missed: "Manquée",
    correctWellDone: "Bravo ! C'est exact.",
    notQuiteWhy: "Pas tout à fait — voici pourquoi :",
    quizComplete: "Quiz terminé",
    scoreLabel: "Score",
    accuracyLabel: "Précision",
    keyTakeaway: "À retenir",
    savingAttempt: "Enregistrement du résultat...",
    savedProfile: "Enregistré dans votre profil.",
    questionBreakdown: "Détail des questions",
    yourChoice: "Votre choix :",
    correctAnswer: "Bonne réponse :",
    lockedInLine: "C'est noté ! On vérifie votre réponse ?",
    thinkingFirstLine: "Hmm... quelle réponse vous semble juste ?",
    thinkingNextLine: "Voyons voir ! Que pensez-vous de celle-ci ?",
    correctQuips: ["Super ! Bien joué !", "Exactement ! Bravo !", "Quelle belle mémoire !"],
    incorrectQuips: [
      "Presque ! Regardons pourquoi ensemble.",
      "Question subtile ! Voici l'explication.",
      "Pas de souci, découvrons la réponse !",
    ],
    perfPerfect: "Brillant ! Vous maîtrisez ce sujet !",
    perfGood: "Beau travail ! Vous progressez vite.",
    perfKeepGoing: "Chaque question est une occasion d'apprendre. Continuez !",
    resultQuipPerfect: "Score parfait ! Votre curiosité fait des merveilles !",
    resultQuipGood: "Bravo ! Ces notions sont bien restées !",
    resultQuipKeepGoing: "Bel effort sur ce sujet ! Consultez le résumé ci-dessus.",
  },
  subjects: {
    "Artificial Intelligence": "Intelligence artificielle",
    "Computer Science": "Informatique",
    Mathematics: "Mathématiques",
    Economics: "Économie",
    Psychology: "Psychologie",
    History: "Histoire",
    Physics: "Physique",
    Biology: "Biologie",
    Philosophy: "Philosophie",
    Business: "Affaires",
    Interdisciplinary: "Interdisciplinaire",
    "General Knowledge": "Culture générale",
    "Politics & Society": "Politique et Société",
    "Arts & Culture": "Arts et Culture",
  },
  complexityLabels: {
    beginner: "débutant",
    intermediate: "intermédiaire",
    advanced: "avancé",
  },
  lengthLabels: {
    concise: "concis",
    balanced: "équilibré",
    deep: "approfondi",
  },
};

const DE_STRINGS: UIStrings = {
  nav: {
    home: "Start",
    discover: "Entdecken",
    knowledge: "Wissen",
    personalize: "Anpassen",
    signIn: "Anmelden",
    account: "Konto",
    fullscreen: "Vollbildmodus",
    exitFullscreen: "Vollbild beenden",
  },
  loading: {
    openingSpace: "Dein Lesebereich wird geöffnet",
    restoringSession: "Sitzung und Einstellungen werden geladen.",
    loadingCuriosity: "Curiosity wird geladen...",
    loadingPreferences: "Einstellungen werden geladen...",
  },
  home: {
    searchPlaceholder: "Suche ein Thema oder eine Frage...",
    searchButton: "Suchen",
    loading: "Lädt...",
    buildingFlashCards: "Deine 10 Lernkarten werden erstellt...",
    previousSearches: "Frühere Suchen",
    searchForQuery: (q) => `„${q}“ suchen`,
    openFlashCards: "10 Karten öffnen",
    exploreMore: "Mehr entdecken",
    enterTopicError: "Gib ein Thema oder eine Frage ein.",
    clearSearch: "Suche löschen",
  },
  knowledge: {
    studioLabel: "Wissens-Studio",
    title: "Was möchtest du lernen?",
    subtitle:
      "Gib ein Konzept oder historisches Ereignis ein, um zehn interaktive Lernkarten zu erstellen.",
    inputPlaceholder: "z. B. Wie entstehen Schwarze Löcher?",
    generate: "Erstellen",
    composing: "Erstelle...",
    tryLabel: "Probiere:",
    suggestedTopics: [
      "Schwarzes Loch",
      "Spieltheorie",
      "Satz von Bayes",
      "Buchdruck",
    ],
    buildingSequence: "Deine 10-teilige Serie wird erstellt...",
    yourGeneratedTopics: "Deine erstellten Themen",
    tenPageGuides: "Zehn-Karten-Guides",
    resumeSequence: "Offene Serie fortsetzen",
    back: "Zurück",
    topics: "Themen",
    pageOf: (n, total) => `Seite ${n} von ${total}`,
    previousPage: "Vorherige Seite",
    nextPage: "Nächste Seite",
  },
  discover: {
    curatingFive: "Fünf frische Ideen werden gewählt",
    preparingTitle: "Dein Entdecken-Feed wird vorbereitet",
    preparingSubtitle: "Ausgewählt nach deinen Themen, deinem Niveau und deinem Leseverhalten.",
    feedUnavailable: "Feed nicht verfügbar",
    retry: "Erneut versuchen",
    nothingQueued: "Noch nichts geladen",
    readyTitle: "Bereit für neue Entdeckungen",
    readySubtitle: "Tippe unten, um frische Erklärungen zu laden.",
    loadDiscover: "Entdecken laden",
    minRead: (m) => `~${m} Min. Lesezeit`,
    connectedIdeas: "Verwandte Ideen:",
    loadingMore: "Weitere Konzepte werden geladen...",
    curatingNextFive: "Nächste fünf Konzepte werden geladen",
    previousConcept: "Vorheriges Konzept",
    nextConcept: "Nächstes Konzept",
  },
  personalize: {
    readingProfile: "Leseprofil",
    title: "Curiosity anpassen",
    subtitle: "Bestimme, welche Themen in Entdecken erscheinen und wie sie erklärt werden.",
    accountTitle: "Konto & Synchronisierung",
    accountSignedInDesc: "Deine gelernten Interessen und Verläufe sind in diesem Konto gespeichert.",
    accountSignedOutDesc:
      "Melde dich an oder erstelle ein Konto für dein eigenes Curiosity-Profil.",
    signOut: "Abmelden",
    fullLogin: "Anmeldeseite",
    registrationPage: "Registrierung",
    signIn: "Anmelden",
    createAccount: "Konto erstellen",
    yourName: "Dein Name",
    emailAddress: "E-Mail-Adresse",
    password: "Passwort",
    passwordHint: "Passwort (8+ Zeichen)",
    pleaseWait: "Bitte warten...",
    saveAndRegister: "Profil speichern & registrieren",
    explicitTitle: "Ausdrückliche Interessen",
    explicitSubtitle: "Wähle Themen oder füge eigene hinzu — auch ohne Anmeldung.",
    openDiscoverFeed: "Entdecken öffnen",
    chooseTopics: "Themen wählen",
    selectedInterests: (n) => `Ausgewählte Interessen (${n})`,
    emptyInterestsHint: "Wähle oben ein Thema oder füge unten ein eigenes hinzu.",
    customPlaceholder: "Eigenes Interesse hinzufügen (z. B. Spieltheorie)",
    add: "Hinzufügen",
    frequencyTitle: "Themenhäufigkeit",
    frequencySubtitle: "Zeige mehr oder weniger aus einem Fachgebiet.",
    less: "weniger",
    neutral: "neutral",
    more: "mehr",
    complexity: "Komplexität",
    explanationLength: "Erklärungslänge",
    language: "Sprache",
    learnedTitle: "Automatisch gelernte Interessen",
    recordedEvents: (n) => `${n} Ereignisse erfasst`,
    noSignalsYet:
      "Noch keine Signale erfasst. Lies in Entdecken oder Wissen, um sie hier zu sehen.",
    explicitTag: "· Gewähltes Interesse",
    signalLabel: "Signal",
    interactionsMeta: (count, secs) => `${count} Interaktionen · ${secs}s aktive Lesezeit`,
    quizRecallTitle: "Quiz-Verlauf",
    completedCount: (n) => `${n} abgeschlossen`,
    avgAccuracy: (pct) => ` · ${pct}% Genauigkeit`,
    noQuizYet: "Schließe ein Quiz nach den 10 Karten ab, um deine Ergebnisse zu sehen.",
    completedLabel: "Abgeschlossen",
    privacyTitle: "Datenschutz & Steuerung",
    behaviouralTitle: "Verhaltensbasierte Anpassung",
    behaviouralDesc: "Passt Entdecken anhand von Lesezeit und Scrolltiefe an.",
    resetLearned: "Gelernte Interessen zurücksetzen",
    deleteAll: "Verlauf & Daten löschen",
    addedMsg: (item) => `„${item}“ hinzugefügt.`,
    removedMsg: (item) => `„${item}“ entfernt.`,
    langSwitchedMsg: (label) => `Sprache auf ${label} umgestellt. Inhalte werden auf ${label} geladen.`,
    resetDoneMsg: "Gelernte Interessen wurden zurückgesetzt.",
    deleteDoneMsg: "Alle gespeicherten Daten wurden gelöscht.",
  },
  quiz: {
    completeBanner: "Curios Quiz abgeschlossen!",
    completed: "Abgeschlossen",
    letsGo: "Los geht's!",
    maybeLater: "Später",
    hearCurio: "Curio vorlesen lassen",
    dialogueLines: (shortTopic, subject) => [
      `Oh, das war spannend! Wollen wir testen, was du zu ${shortTopic} weißt?`,
      `Dieses ${subject}-Thema war klasse! Lust auf ein kurzes Quiz?`,
      `„${shortTopic}“ steckt voller cooler Fakten! Bereit für ein Mini-Quiz?`,
    ],
    voiceOn: "Curios Stimme an",
    soundOff: "Ton aus",
    thinkingQuestions: "Curio überlegt sich Fragen...",
    preparingQuiz: "Quiz wird vorbereitet",
    preparingDesc: (d) => `Erstelle Fragen (${d}) direkt aus dem gelesenen Inhalt.`,
    alreadyCompletedLabel: "Quiz abgeschlossen",
    alreadyFinishedTitle: "Du hast dieses Quiz schon gemacht!",
    alreadyFinishedBody: (score, total, acc) =>
      `Dein Ergebnis ist ${score}/${total} (${acc}%). Pro Thema gibt es einen Versuch.`,
    quizUnavailable: "Quiz nicht verfügbar",
    oopsTitle: "Ups! Ein kleines Problem",
    retry: "Erneut versuchen",
    backToHome: "Zurück zum Start",
    backToKnowledge: "Zurück zu Wissen",
    questionOf: (n, total) => `Frage ${n} von ${total}`,
    focusLabel: "Fokus:",
    pickOptionHint: "Wähle eine Antwort aus.",
    readyHint: "Bereit!",
    checkAnswer: "Prüfen",
    nextQuestion: "Nächste Frage",
    seeResults: "Ergebnisse anzeigen",
    correct: "Richtig",
    incorrect: "Falsch",
    missed: "Verfehlt",
    correctWellDone: "Richtig! Gut gemacht.",
    notQuiteWhy: "Nicht ganz — darum:",
    quizComplete: "Quiz beendet",
    scoreLabel: "Punkte",
    accuracyLabel: "Genauigkeit",
    keyTakeaway: "Wichtigste Erkenntnis",
    savingAttempt: "Ergebnis wird gespeichert...",
    savedProfile: "In deinem Profil gespeichert.",
    questionBreakdown: "Auswertung",
    yourChoice: "Deine Wahl:",
    correctAnswer: "Richtige Antwort:",
    lockedInLine: "Eingeloggt! Sollen wir deine Antwort prüfen?",
    thinkingFirstLine: "Hmm... welche Antwort klingt richtig?",
    thinkingNextLine: "Mal sehen! Was meinst du hierzu?",
    correctQuips: ["Super! Voll getroffen!", "Genau richtig!", "Starkes Gedächtnis!"],
    incorrectQuips: [
      "Fast! Schauen wir uns den Grund an.",
      "Knifflig! Hier ist die Erklärung.",
      "Kein Problem — schauen wir nach!",
    ],
    perfPerfect: "Brillant! Du hast das Thema gemeistert!",
    perfGood: "Gute Arbeit! Du hast es drauf.",
    perfKeepGoing: "Jede Frage bringt dich weiter. Bleib neugierig!",
    resultQuipPerfect: "Volle Punktzahl! Was für eine Superkraft!",
    resultQuipGood: "Toll gemacht! Das Wissen ist hängen geblieben!",
    resultQuipKeepGoing: "Starker Einsatz! Schau dir oben die Erklärung an.",
  },
  subjects: {
    "Artificial Intelligence": "Künstliche Intelligenz",
    "Computer Science": "Informatik",
    Mathematics: "Mathematik",
    Economics: "Wirtschaft",
    Psychology: "Psychologie",
    History: "Geschichte",
    Physics: "Physik",
    Biology: "Biologie",
    Philosophy: "Philosophie",
    Business: "Unternehmen",
    Interdisciplinary: "Interdisziplinär",
    "General Knowledge": "Allgemeinwissen",
    "Politics & Society": "Politik & Gesellschaft",
    "Arts & Culture": "Kunst & Kultur",
  },
  complexityLabels: {
    beginner: "Einsteiger",
    intermediate: "Mittel",
    advanced: "Fortgeschritten",
  },
  lengthLabels: {
    concise: "kurz",
    balanced: "ausgewogen",
    deep: "ausführlich",
  },
};

const HI_STRINGS: UIStrings = {
  nav: {
    home: "होम",
    discover: "खोजें",
    knowledge: "ज्ञान",
    personalize: "पसंद",
    signIn: "साइन इन",
    account: "खाता",
    fullscreen: "फ़ुलस्क्रीन मोड",
    exitFullscreen: "फ़ुलस्क्रीन बंद करें",
  },
  loading: {
    openingSpace: "आपका रीडिंग स्पेस खुल रहा है",
    restoringSession: "आपका सत्र और पसंद लोड हो रहे हैं।",
    loadingCuriosity: "Curiosity लोड हो रहा है...",
    loadingPreferences: "पसंद लोड हो रही हैं...",
  },
  home: {
    searchPlaceholder: "कोई भी विषय या सवाल खोजें...",
    searchButton: "खोजें",
    loading: "लोड हो रहा है...",
    buildingFlashCards: "आपके 10 फ़्लैश कार्ड बन रहे हैं...",
    previousSearches: "पिछली खोजें",
    searchForQuery: (q) => `"${q}" खोजें`,
    openFlashCards: "10 फ़्लैश कार्ड खोलें",
    exploreMore: "और खोजें",
    enterTopicError: "खोजने के लिए कोई विषय या सवाल लिखें।",
    clearSearch: "खोज साफ़ करें",
  },
  knowledge: {
    studioLabel: "गहन ज्ञान स्टूडियो",
    title: "आज आप क्या सीखना चाहते हैं?",
    subtitle:
      "किसी भी विषय या ऐतिहासिक घटना को लिखें और 10 इंटरैक्टिव फ़्लैश कार्ड तुरंत पढ़ें।",
    inputPlaceholder: "जैसे: कृष्ण विवर कैसे बनते हैं?",
    generate: "बनाएँ",
    composing: "बन रहा है...",
    tryLabel: "आज़माएँ:",
    suggestedTopics: [
      "कृष्ण विवर",
      "प्रकाश-संश्लेषण",
      "रेशम मार्ग",
      "अभाज्य संख्या",
    ],
    buildingSequence: "आपकी 10-पेज गाइड बन रही है...",
    yourGeneratedTopics: "आपके बनाए विषय",
    tenPageGuides: "10-पेज गाइड",
    resumeSequence: "पिछली गाइड जारी रखें",
    back: "वापस",
    topics: "विषय",
    pageOf: (n, total) => `पेज ${n} / ${total}`,
    previousPage: "पिछला पेज",
    nextPage: "अगला पेज",
  },
  discover: {
    curatingFive: "पाँच नए विचार चुन रहे हैं",
    preparingTitle: "आपका खोजें फ़ीड तैयार हो रहा है",
    preparingSubtitle: "आपकी पसंद और पढ़ने की आदतों के अनुसार संतुलित किया जा रहा है।",
    feedUnavailable: "फ़ीड उपलब्ध नहीं",
    retry: "पुनः प्रयास करें",
    nothingQueued: "अभी कुछ नहीं है",
    readyTitle: "नई खोज के लिए तैयार",
    readySubtitle: "नई जानकारी लोड करने के लिए नीचे क्लिक करें।",
    loadDiscover: "खोजें लोड करें",
    minRead: (m) => `~${m} मिनट पढ़ें`,
    connectedIdeas: "जुड़े विचार:",
    loadingMore: "और तथ्य लोड हो रहे हैं...",
    curatingNextFive: "अगले पाँच तथ्य तैयार हो रहे हैं",
    previousConcept: "पिछला तथ्य",
    nextConcept: "अगला तथ्य",
  },
  personalize: {
    readingProfile: "पठन प्रोफ़ाइल",
    title: "Curiosity को अपनी पसंद के अनुसार बनाएँ",
    subtitle: "तय करें कि खोजें फ़ीड में कौन से विषय दिखें और उत्तर कितने विस्तार से हों।",
    accountTitle: "खाता और सिंक",
    accountSignedInDesc: "आपकी सीखी हुई रुचियाँ और इतिहास इस खाते में सुरक्षित हैं।",
    accountSignedOutDesc:
      "अपनी अलग प्रोफ़ाइल सुरक्षित रखने के लिए साइन इन या रजिस्टर करें।",
    signOut: "साइन आउट",
    fullLogin: "लॉगिन पेज",
    registrationPage: "रजिस्ट्रेशन पेज",
    signIn: "साइन इन",
    createAccount: "खाता बनाएँ",
    yourName: "आपका नाम",
    emailAddress: "ईमेल पता",
    password: "पासवर्ड",
    passwordHint: "पासवर्ड (8+ अक्षर)",
    pleaseWait: "कृपया प्रतीक्षा करें...",
    saveAndRegister: "प्रोफ़ाइल सहेजें और रजिस्टर करें",
    explicitTitle: "आपकी चुनी हुई रुचियाँ",
    explicitSubtitle: "बिना साइन इन किए भी विषय चुनें या अपने विषय जोड़ें।",
    openDiscoverFeed: "खोजें फ़ीड खोलें",
    chooseTopics: "विषय चुनें",
    selectedInterests: (n) => `चुनी गई रुचियाँ (${n})`,
    emptyInterestsHint: "ऊपर से कोई विषय चुनें या नीचे अपना विषय जोड़ें।",
    customPlaceholder: "अपना विषय जोड़ें (जैसे: खगोल विज्ञान)",
    add: "जोड़ें",
    frequencyTitle: "विषयों की आवृत्ति",
    frequencySubtitle: "किसी विषय को हटाए बिना उसे कम या ज़्यादा देखें।",
    less: "कम",
    neutral: "सामान्य",
    more: "ज़्यादा",
    complexity: "कठिनाई स्तर",
    explanationLength: "व्याख्या की लंबाई",
    language: "भाषा",
    learnedTitle: "अपने आप सीखी गई रुचियाँ",
    recordedEvents: (n) => `${n} दर्ज गतिविधियाँ`,
    noSignalsYet:
      "अभी तक कोई गतिविधि दर्ज नहीं है। खोजें या ज्ञान में पढ़ते ही आपके संकेत यहाँ दिखेंगे।",
    explicitTag: "· चुनी हुई रुचि",
    signalLabel: "संकेत",
    interactionsMeta: (count, secs) => `${count} बार पढ़ा · ${secs} सेकंड सक्रिय`,
    quizRecallTitle: "क्विज़ इतिहास",
    completedCount: (n) => `${n} पूरे`,
    avgAccuracy: (pct) => ` · ${pct}% औसत सटीकता`,
    noQuizYet: "ज्ञान में 10 फ़्लैश कार्ड पूरे करके क्विज़ दें और यहाँ स्कोर देखें।",
    completedLabel: "पूरा हुआ",
    privacyTitle: "गोपनीयता और नियंत्रण",
    behaviouralTitle: "व्यवहार आधारित सुझाव",
    behaviouralDesc: "आपके पढ़ने के समय और स्क्रॉल के अनुसार फ़ीड को बेहतर बनाता है।",
    resetLearned: "सीखी रुचियाँ रीसेट करें",
    deleteAll: "सारा इतिहास और डेटा हटाएँ",
    addedMsg: (item) => `"${item}" जोड़ा गया।`,
    removedMsg: (item) => `"${item}" हटाया गया।`,
    langSwitchedMsg: (label) => `भाषा ${label} में बदल गई है। नया कंटेंट ${label} में लोड होगा।`,
    resetDoneMsg: "सीखी गई रुचियों को रीसेट कर दिया गया है।",
    deleteDoneMsg: "सारा सहेजा गया डेटा हटा दिया गया है।",
  },
  quiz: {
    completeBanner: "Curio की क्विज़ पूरी हुई!",
    completed: "पूरा हुआ",
    letsGo: "चलो शुरू करें!",
    maybeLater: "बाद में",
    hearCurio: "Curio को सुनें",
    dialogueLines: (shortTopic, subject) => [
      `वाह, यह कितना रोचक था! देखें आपको ${shortTopic} कितना याद रहा?`,
      `${subject} का यह विषय मज़ेदार था! एक छोटी क्विज़ खेलें?`,
      `"${shortTopic}" में कमाल की जानकारी थी! क्या क्विज़ शुरू करें?`,
    ],
    voiceOn: "Curio की आवाज़ चालू",
    soundOff: "आवाज़ बंद",
    thinkingQuestions: "Curio सवाल सोच रहा है...",
    preparingQuiz: "आपकी क्विज़ तैयार हो रही है",
    preparingDesc: (d) => `पढ़े हुए विषय से ${d} स्तर के मज़ेदार सवाल बनाए जा रहे हैं।`,
    alreadyCompletedLabel: "क्विज़ पहले पूरी हो चुकी है",
    alreadyFinishedTitle: "आप यह क्विज़ पहले ही पूरी कर चुके हैं!",
    alreadyFinishedBody: (score, total, acc) =>
      `आपका स्कोर ${score}/${total} (${acc}%) था। हर विषय पर केवल एक प्रयास है।`,
    quizUnavailable: "क्विज़ उपलब्ध नहीं है",
    oopsTitle: "अरे! थोड़ी दिक्कत आ गई",
    retry: "पुनः प्रयास करें",
    backToHome: "होम पर वापस",
    backToKnowledge: "ज्ञान पर वापस",
    questionOf: (n, total) => `सवाल ${n} / ${total}`,
    focusLabel: "विषय:",
    pickOptionHint: "अपना जवाब चुनें।",
    readyHint: "आगे बढ़ने के लिए तैयार!",
    checkAnswer: "जाँचें",
    nextQuestion: "अगला सवाल",
    seeResults: "नतीजे देखें",
    correct: "सही",
    incorrect: "गलत",
    missed: "चूक गए",
    correctWellDone: "सही जवाब! बहुत बढ़िया।",
    notQuiteWhy: "कोई बात नहीं — कारण देखें:",
    quizComplete: "क्विज़ समाप्त",
    scoreLabel: "स्कोर",
    accuracyLabel: "सटीकता",
    keyTakeaway: "मुख्य बात",
    savingAttempt: "स्कोर सहेजा जा रहा है...",
    savedProfile: "आपकी प्रोफ़ाइल में सहेजा गया।",
    questionBreakdown: "सवालों का विवरण",
    yourChoice: "आपका जवाब:",
    correctAnswer: "सही जवाब:",
    lockedInLine: "चुन लिया! अब जाँचें?",
    thinkingFirstLine: "हम्म... कौन सा जवाब सही लगता है?",
    thinkingNextLine: "चलो देखें! इस बारे में क्या ख्याल है?",
    correctQuips: ["शाबाश! बिल्कुल सही!", "कमाल कर दिया!", "बहुत तेज़ याददाश्त है!"],
    incorrectQuips: [
      "क़रीब थे! आइए कारण समझते हैं।",
      "थोड़ा कठिन था! सही जानकारी देखें।",
      "कोई बात नहीं—चलिए सीखते हैं!",
    ],
    perfPerfect: "शानदार! आपने पूरा विषय समझ लिया!",
    perfGood: "बहुत अच्छा काम! आपकी पकड़ मजबूत हो रही है।",
    perfKeepGoing: "हर सवाल नया सीखने का मौका है। आगे बढ़ते रहें!",
    resultQuipPerfect: "पूरे नंबर! आपकी जिज्ञासा कमाल की है!",
    resultQuipGood: "वाह! ज़रूरी बातें आपको अच्छे से याद रहीं!",
    resultQuipKeepGoing: "अच्छी कोशिश! ऊपर विवरण ज़रूर देखें।",
  },
  subjects: {
    "Artificial Intelligence": "कृत्रिम बुद्धि",
    "Computer Science": "कंप्यूटर विज्ञान",
    Mathematics: "गणित",
    Economics: "अर्थशास्त्र",
    Psychology: "मनोविज्ञान",
    History: "इतिहास",
    Physics: "भौतिकी",
    Biology: "जीवविज्ञान",
    Philosophy: "दर्शनशास्त्र",
    Business: "व्यवसाय",
    Interdisciplinary: "अंतरविषयक",
    "General Knowledge": "सामान्य ज्ञान",
    "Politics & Society": "राजनीति और समाज",
    "Arts & Culture": "कला और संस्कृति",
  },
  complexityLabels: {
    beginner: "आसान",
    intermediate: "मध्यम",
    advanced: "उच्च",
  },
  lengthLabels: {
    concise: "संक्षिप्त",
    balanced: "संतुलित",
    deep: "विस्तृत",
  },
};

const JA_STRINGS: UIStrings = {
  nav: {
    home: "ホーム",
    discover: "発見",
    knowledge: "知識",
    personalize: "設定",
    signIn: "ログイン",
    account: "アカウント",
    fullscreen: "全画面モード",
    exitFullscreen: "全画面を終了",
  },
  loading: {
    openingSpace: "読書スペースを開いています",
    restoringSession: "セッションと設定を復元しています。",
    loadingCuriosity: "Curiosityを読み込み中...",
    loadingPreferences: "設定を読み込み中...",
  },
  home: {
    searchPlaceholder: "トピックや質問を検索...",
    searchButton: "検索",
    loading: "読み込み中...",
    buildingFlashCards: "10枚のカードを作成中...",
    previousSearches: "最近の検索",
    searchForQuery: (q) => `「${q}」を検索`,
    openFlashCards: "10枚のカードを開く",
    exploreMore: "もっと探す",
    enterTopicError: "検索したいトピックを入力してください。",
    clearSearch: "検索をクリア",
  },
  knowledge: {
    studioLabel: "ディープ学習スタジオ",
    title: "何を学びたいですか？",
    subtitle: "気になる概念や歴史上の出来事を入力して、10枚のインタラクティブカードを作成しましょう。",
    inputPlaceholder: "例：ブラックホールはどう生まれる？",
    generate: "作成",
    composing: "作成中...",
    tryLabel: "おすすめ:",
    suggestedTopics: ["ブラックホール", "ゲーム理論", "ベイズの定理", "活版印刷"],
    buildingSequence: "10ページのガイドを作成中...",
    yourGeneratedTopics: "作成したトピック",
    tenPageGuides: "10ページガイド",
    resumeSequence: "続きから読む",
    back: "戻る",
    topics: "トピック",
    pageOf: (n, total) => `${n} / ${total} ページ`,
    previousPage: "前のページ",
    nextPage: "次のページ",
  },
  discover: {
    curatingFive: "5つの新しいアイデアを選択中",
    preparingTitle: "発見フィードを準備中",
    preparingSubtitle: "興味のある分野や難易度、読書履歴に合わせて選んでいます。",
    feedUnavailable: "フィードを読み込めません",
    retry: "再試行",
    nothingQueued: "まだ項目がありません",
    readyTitle: "新しい発見の準備完了",
    readySubtitle: "下をタップして最新の解説を読み込みましょう。",
    loadDiscover: "発見を読み込む",
    minRead: (m) => `約${m}分`,
    connectedIdeas: "関連アイデア:",
    loadingMore: "さらに読み込み中...",
    curatingNextFive: "次の5件を準備中",
    previousConcept: "前へ",
    nextConcept: "次へ",
  },
  personalize: {
    readingProfile: "読書プロフィール",
    title: "Curiosityをカスタマイズ",
    subtitle: "発見フィードに表示されるテーマや解説の深さを設定できます。",
    accountTitle: "アカウントと同期",
    accountSignedInDesc: "学習した興味と履歴はこのアカウントに保存されています。",
    accountSignedOutDesc: "ログインまたは登録すると、あなた専用のプロフィールを保存できます。",
    signOut: "ログアウト",
    fullLogin: "ログインページ",
    registrationPage: "新規登録ページ",
    signIn: "ログイン",
    createAccount: "アカウント作成",
    yourName: "お名前",
    emailAddress: "メールアドレス",
    password: "パスワード",
    passwordHint: "パスワード（8文字以上）",
    pleaseWait: "お待ちください...",
    saveAndRegister: "保存して登録",
    explicitTitle: "登録した興味",
    explicitSubtitle: "ログイン前でもトピック選択や追加ができます。",
    openDiscoverFeed: "発見フィードへ",
    chooseTopics: "トピックを選ぶ",
    selectedInterests: (n) => `選択中の興味（${n}）`,
    emptyInterestsHint: "上から選ぶか、下で好きなテーマを追加してください。",
    customPlaceholder: "興味を追加（例：ゲーム理論）",
    add: "追加",
    frequencyTitle: "分野ごとの表示頻度",
    frequencySubtitle: "分野を削除せずに表示の多さを調整できます。",
    less: "少なめ",
    neutral: "標準",
    more: "多め",
    complexity: "難易度",
    explanationLength: "解説の長さ",
    language: "言語",
    learnedTitle: "自動学習された興味",
    recordedEvents: (n) => `${n} 件の記録`,
    noSignalsYet: "まだ記録がありません。発見や知識を読むと自動的に表示されます。",
    explicitTag: "· 選択済み",
    signalLabel: "スコア",
    interactionsMeta: (count, secs) => `${count} 回閲覧 · ${secs}秒読書`,
    quizRecallTitle: "クイズ履歴",
    completedCount: (n) => `${n} 回完了`,
    avgAccuracy: (pct) => ` · 平均正答率 ${pct}%`,
    noQuizYet: "10枚のカードのあとのクイズを完了するとここに記録されます。",
    completedLabel: "完了",
    privacyTitle: "プライバシーと管理",
    behaviouralTitle: "閲覧に基づくパーソナライズ",
    behaviouralDesc: "読書時間とスクロール量に応じて発見フィードを調整します。",
    resetLearned: "学習済み興味をリセット",
    deleteAll: "履歴とデータを削除",
    addedMsg: (item) => `「${item}」を追加しました。`,
    removedMsg: (item) => `「${item}」を削除しました。`,
    langSwitchedMsg: (label) => `言語を${label}に切り替えました。新しい内容は${label}で表示されます。`,
    resetDoneMsg: "自動学習された興味をリセットしました。",
    deleteDoneMsg: "保存された履歴とデータをすべて削除しました。",
  },
  quiz: {
    completeBanner: "Curioのクイズ完了！",
    completed: "完了",
    letsGo: "やってみる！",
    maybeLater: "あとで",
    hearCurio: "Curioの声を聴く",
    dialogueLines: (shortTopic, subject) => [
      `面白かったね！「${shortTopic}」をどれくらい覚えてるかな？`,
      `${subject}の話、すごく興味深かったね！ミニクイズに挑戦してみる？`,
      `「${shortTopic}」の発見がいっぱい！クイズで楽しくおさらいしよう？`,
    ],
    voiceOn: "Curio音声オン",
    soundOff: "音声オフ",
    thinkingQuestions: "Curioが問題を考え中...",
    preparingQuiz: "クイズを準備中",
    preparingDesc: (d) => `読んだ内容から${d}レベルの問題を作っています。`,
    alreadyCompletedLabel: "クイズ完了済み",
    alreadyFinishedTitle: "このクイズは完了済みです！",
    alreadyFinishedBody: (score, total, acc) =>
      `前回の記録は ${score}/${total}（正答率 ${acc}%）です。挑戦は1回のみです。`,
    quizUnavailable: "クイズを利用できません",
    oopsTitle: "おっと、少しエラーが起きました",
    retry: "再試行",
    backToHome: "ホームに戻る",
    backToKnowledge: "知識に戻る",
    questionOf: (n, total) => `問題 ${n} / ${total}`,
    focusLabel: "テーマ:",
    pickOptionHint: "選択肢を選んでね。",
    readyHint: "準備OK！",
    checkAnswer: "答え合わせ",
    nextQuestion: "次の問題",
    seeResults: "結果を見る",
    correct: "正解",
    incorrect: "不正解",
    missed: "不正解",
    correctWellDone: "正解！よくできました。",
    notQuiteWhy: "惜しい！理由を見てみよう：",
    quizComplete: "クイズ完了",
    scoreLabel: "スコア",
    accuracyLabel: "正答率",
    keyTakeaway: "重要ポイント",
    savingAttempt: "結果を保存中...",
    savedProfile: "プロフィールに保存しました。",
    questionBreakdown: "問題のふりかえり",
    yourChoice: "あなたの選択:",
    correctAnswer: "正解:",
    lockedInLine: "決定！答え合わせする？",
    thinkingFirstLine: "うーん…どれが正しいと思う？",
    thinkingNextLine: "さあ、この問題はどうかな？",
    correctQuips: ["やったね！大正解！", "ぴったり正解！すごい！", "記憶力ばっちりだね！"],
    incorrectQuips: [
      "惜しかったね！一緒に解説を見よう。",
      "ちょっと難しい問題だね！ポイントを確認しよう。",
      "大丈夫！ここで覚えちゃおう！",
    ],
    perfPerfect: "素晴らしい！完璧に理解できています！",
    perfGood: "よくできました！しっかり身についています。",
    perfKeepGoing: "一つひとつの問題が新しい学びです。このまま楽しもう！",
    resultQuipPerfect: "全問正解！好奇心パワー全開だね！",
    resultQuipGood: "すごい！ちゃんと覚えていたね！",
    resultQuipKeepGoing: "いいチャレンジだったよ！上の解説も見てみてね。",
  },
  subjects: {
    "Artificial Intelligence": "人工知能",
    "Computer Science": "コンピュータ科学",
    Mathematics: "数学",
    Economics: "経済学",
    Psychology: "心理学",
    History: "歴史",
    Physics: "物理学",
    Biology: "生物学",
    Philosophy: "哲学",
    Business: "ビジネス",
    Interdisciplinary: "学際",
    "General Knowledge": "一般教養",
    "Politics & Society": "政治と社会",
    "Arts & Culture": "芸術と文化",
  },
  complexityLabels: {
    beginner: "初級",
    intermediate: "中級",
    advanced: "上級",
  },
  lengthLabels: {
    concise: "簡潔",
    balanced: "標準",
    deep: "詳細",
  },
};

export const UI_TRANSLATIONS: Record<AppLanguage, UIStrings> = {
  en: EN_STRINGS,
  es: ES_STRINGS,
  fr: FR_STRINGS,
  de: DE_STRINGS,
  hi: HI_STRINGS,
  ja: JA_STRINGS,
};

export function getUIText(rawLang?: string | null): UIStrings {
  return UI_TRANSLATIONS[normalizeLang(rawLang)];
}

export function translateSubject(subject: string, rawLang?: string | null): string {
  const dict = getUIText(rawLang).subjects;
  return dict[subject] || subject;
}

export function translateDifficulty(
  level: "beginner" | "intermediate" | "advanced" | string,
  rawLang?: string | null
): string {
  const dict = getUIText(rawLang).complexityLabels;
  if (level === "beginner" || level === "intermediate" || level === "advanced") {
    return dict[level];
  }
  return level;
}

export function translateLength(
  len: "concise" | "balanced" | "deep",
  rawLang?: string | null
): string {
  return getUIText(rawLang).lengthLabels[len] || len;
}
