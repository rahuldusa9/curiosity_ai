"""Rich multilingual featured topic pool for GET /api/topics/featured.

Matches frontend/app/api/topics/featured/route.ts so home cards display
distinct pastel gradients, custom illustrations, localized curiosity hooks,
and fresh randomization weighted toward the user's explicit interests.
"""

from __future__ import annotations

import secrets
from typing import Any

SUPPORTED_LANGUAGES = {"en", "es", "fr", "de", "hi", "ja"}

FEATURED_TOPIC_POOL: list[dict[str, Any]] = [
    {
        "id": "black_holes",
        "subject": "Physics",
        "illustration": "physics",
        "gradientClass": "from-[#FBF0C9] via-[#FDF6DC] to-[#FFFDF9]",
        "borderClass": "border-[#C99B2C]/25 hover:border-[#C99B2C]/55",
        "accent": "#7A5F15",
        "locales": {
            "en": {"title": "How do black holes form?", "excerpt": "When massive stars collapse past a critical boundary, escape velocity surpasses light speed.", "query": "Black hole"},
            "es": {"title": "¿Cómo se forman los agujeros negros?", "excerpt": "Cuando estrellas masivas colapsan, ni siquiera la luz puede escapar de su gravedad.", "query": "Agujero negro"},
            "fr": {"title": "Comment se forment les trous noirs ?", "excerpt": "Lorsque des étoiles massives s'effondrent, même la lumière ne peut plus s'échapper.", "query": "Trou noir"},
            "de": {"title": "Wie entstehen Schwarze Löcher?", "excerpt": "Wenn massereiche Sterne kollabieren, kann selbst Licht ihrer Schwerkraft nicht entkommen.", "query": "Schwarzes Loch"},
            "hi": {"title": "ब्लैक होल कैसे बनते हैं?", "excerpt": "जब विशाल तारे अपने गुरुत्वाकर्षण में सिमट जाते हैं, तो प्रकाश भी बाहर नहीं निकल पाता।", "query": "कृष्ण विवर"},
            "ja": {"title": "ブラックホールはどう生まれる？", "excerpt": "巨大な星が重力崩壊すると、光さえ脱出できない境界が生まれます。", "query": "ブラックホール"},
        },
    },
    {
        "id": "attention_ai",
        "subject": "Artificial Intelligence",
        "illustration": "ai",
        "gradientClass": "from-[#EDE6FA] via-[#F4EFFC] to-[#FFFDF9]",
        "borderClass": "border-[#8875B9]/25 hover:border-[#8875B9]/55",
        "accent": "#6D59A2",
        "locales": {
            "en": {"title": "How attention lets AI read at once", "excerpt": "Transformers weigh every word against every other word in parallel instead of sequentially.", "query": "Transformer (deep learning architecture)"},
            "es": {"title": "Cómo la atención permite leer a la IA", "excerpt": "Los transformadores relacionan todas las palabras de una frase en paralelo.", "query": "Inteligencia artificial"},
            "fr": {"title": "Comment l'attention aide l'IA à lire", "excerpt": "Les transformeurs relient chaque mot à tous les autres en parallèle.", "query": "Intelligence artificielle"},
            "de": {"title": "Wie Aufmerksamkeit KI lesen lässt", "excerpt": "Transformer verknüpfen jedes Wort gleichzeitig mit dem gesamten Kontext.", "query": "Künstliche Intelligenz"},
            "hi": {"title": "आर्टिफिशियल इंटेलिजेंस कैसे सीखता है?", "excerpt": "आधुनिक मॉडल डेटा के पैटर्न से भाषा और तर्क को समानांतर रूप से समझते हैं।", "query": "कृत्रिम बुद्धि"},
            "ja": {"title": "人工知能はどうやって文章を読む？", "excerpt": "大規模モデルは文脈全体を同時に照合して意味を捉えます。", "query": "人工知能"},
        },
    },
    {
        "id": "loss_aversion",
        "subject": "Psychology",
        "illustration": "psychology",
        "gradientClass": "from-[#F9E3DA] via-[#FCEEE8] to-[#FFFDF9]",
        "borderClass": "border-[#D98F7C]/30 hover:border-[#D98F7C]/60",
        "accent": "#9E5543",
        "locales": {
            "en": {"title": "Why losing $20 hurts twice as much", "excerpt": "Prospect theory reveals how our minds weigh losses relative to reference points.", "query": "Prospect theory"},
            "es": {"title": "Por qué perder duele el doble que ganar", "excerpt": "La teoría prospectiva explica cómo evaluamos riesgos y pérdidas cotidianas.", "query": "Teoría prospectiva"},
            "fr": {"title": "Pourquoi perdre fait deux fois plus mal", "excerpt": "La théorie des perspectives révèle l'asymétrie entre gains et pertes.", "query": "Théorie des perspectives"},
            "de": {"title": "Warum Verluste doppelt so stark schmerzen", "excerpt": "Die Prospect Theory erklärt, warum Menschen Risiken asymmetrisch bewerten.", "query": "Prospect Theory"},
            "hi": {"title": "नुकसान का दर्द फायदे से दोगुना क्यों होता है?", "excerpt": "मनोविज्ञान बताता है कि हमारा मस्तिष्क लाभ की तुलना में हानि को ज़्यादा महसूस करता है।", "query": "मनोविज्ञान"},
            "ja": {"title": "なぜ損失は利益の2倍つらいのか？", "excerpt": "プロスペクト理論は、人が基準点から損得を非対称に判断する仕組みを示します。", "query": "プロスペクト理論"},
        },
    },
    {
        "id": "game_theory",
        "subject": "Economics",
        "illustration": "economics",
        "gradientClass": "from-[#DFF1E7] via-[#ECF7F1] to-[#FFFDF9]",
        "borderClass": "border-[#6C9B83]/30 hover:border-[#6C9B83]/60",
        "accent": "#3E6B55",
        "locales": {
            "en": {"title": "Why rivals cluster on the same corner", "excerpt": "Game theory and Nash equilibrium show why competitors often converge on identical choices.", "query": "Game theory"},
            "es": {"title": "Cómo funciona la teoría de juegos", "excerpt": "El equilibrio de Nash explica las decisiones estratégicas entre competidores.", "query": "Teoría de juegos"},
            "fr": {"title": "Comprendre la théorie des jeux", "excerpt": "L'équilibre de Nash révèle pourquoi les acteurs convergent vers des stratégies stables.", "query": "Théorie des jeux"},
            "de": {"title": "Strategie mit der Spieltheorie", "excerpt": "Das Nash-Gleichgewicht erklärt stabile Entscheidungen in Konkurrenzsituationen.", "query": "Spieltheorie"},
            "hi": {"title": "गेम थ्योरी और रणनीति का विज्ञान", "excerpt": "प्रतिस्पर्धा में बेहतर निर्णय लेने के लिए अर्थशास्त्री रणनीतिक संतुलन को देखते हैं।", "query": "अर्थशास्त्र"},
            "ja": {"title": "ライバル店が隣同士に並ぶ理由", "excerpt": "ゲーム理論とナッシュ均衡が、競争の中で選択が似通う仕組みを解き明かします。", "query": "ゲーム理論"},
        },
    },
    {
        "id": "bayes_theorem",
        "subject": "Mathematics",
        "illustration": "math",
        "gradientClass": "from-[#E1ECF8] via-[#EEF4FB] to-[#FFFDF9]",
        "borderClass": "border-[#6E93BA]/30 hover:border-[#6E93BA]/60",
        "accent": "#385E85",
        "locales": {
            "en": {"title": "Why rare tests trigger false alarms", "excerpt": "Bayes' theorem explains why background rarity reshapes every probability update.", "query": "Bayes' theorem"},
            "es": {"title": "El teorema de Bayes y las probabilidades", "excerpt": "Actualizar nuestras creencias con la frecuencia base evita falsas alarmas.", "query": "Teorema de Bayes"},
            "fr": {"title": "Le théorème de Bayes expliqué simplement", "excerpt": "La fréquence de base transforme l'interprétation d'un test même très fiable.", "query": "Théorème de Bayes"},
            "de": {"title": "Der Satz von Bayes im Alltag", "excerpt": "Warum Basisraten darüber entscheiden, wie verlässlich ein Testergebnis wirklich ist.", "query": "Satz von Bayes"},
            "hi": {"title": "बेयज़ प्रमेय और संभावना की समझ", "excerpt": "नई जानकारी मिलने पर संभावनाओं को सही तरीके से अपडेट करने का गणितीय नियम।", "query": "अभाज्य संख्या"},
            "ja": {"title": "ベイズの定理で確率を更新する", "excerpt": "事前確率を考慮すると、珍しい事象の検査結果が直感と違う姿を見せます。", "query": "ベイズの定理"},
        },
    },
    {
        "id": "bioluminescence",
        "subject": "Biology",
        "illustration": "discover",
        "gradientClass": "from-[#E4F4EE] via-[#F2FAF7] to-[#FFFDF9]",
        "borderClass": "border-[#5D9B84]/30 hover:border-[#5D9B84]/60",
        "accent": "#346A56",
        "locales": {
            "en": {"title": "How deep-sea creatures make cold light", "excerpt": "Chemical reactions between luciferin and oxygen light up life in total darkness.", "query": "Bioluminescence"},
            "es": {"title": "Cómo crean luz propia los seres vivos", "excerpt": "La bioluminiscencia transforma energía química en luz fría en las profundidades.", "query": "Bioluminiscencia"},
            "fr": {"title": "Comment le vivant fabrique de la lumière", "excerpt": "La bioluminescence convertit des réactions chimiques en éclats froids sans chaleur.", "query": "Bioluminescence"},
            "de": {"title": "Wie Lebewesen kaltes Licht erzeugen", "excerpt": "Biolumineszenz lässt Tiefseewesen durch chemische Reaktionen leuchten.", "query": "Biolumineszenz"},
            "hi": {"title": "प्रकाश-संश्लेषण से धरती पर जीवन", "excerpt": "पौधे सूर्य के प्रकाश, जल और कार्बन डाइऑक्साइड से भोजन और ऑक्सीजन बनाते हैं।", "query": "प्रकाश-संश्लेषण"},
            "ja": {"title": "深海生物が冷たい光を放つ仕組み", "excerpt": "生物発光は化学反応によって熱をほとんど出さずに光を生み出します。", "query": "生物発光"},
        },
    },
    {
        "id": "printing_press",
        "subject": "History",
        "illustration": "discover",
        "gradientClass": "from-[#FBEAD8] via-[#FDF3E8] to-[#FFFDF9]",
        "borderClass": "border-[#C78F59]/30 hover:border-[#C78F59]/60",
        "accent": "#835224",
        "locales": {
            "en": {"title": "How movable type reshaped Europe", "excerpt": "Gutenberg's press collapsed the cost of copying books and sparked rapid knowledge spread.", "query": "Printing press"},
            "es": {"title": "Cómo la imprenta cambió la historia", "excerpt": "Los tipos móviles redujeron el costo de los libros e impulsaron el conocimiento.", "query": "Imprenta"},
            "fr": {"title": "Comment l'imprimerie a changé l'Europe", "excerpt": "Les caractères mobiles ont diffusé les idées scientifiques à une échelle inédite.", "query": "Imprimerie"},
            "de": {"title": "Wie der Buchdruck Europa veränderte", "excerpt": "Bewegliche Lettern machten Wissen plötzlich bezahlbar und weit verbreitet.", "query": "Buchdruck"},
            "hi": {"title": "मुद्रण क्रांति ने दुनिया को कैसे बदला", "excerpt": "किताबों की छपाई ने विचारों और विज्ञान को हर घर तक पहुँचाया।", "query": "मुद्रण"},
            "ja": {"title": "活版印刷がヨーロッパを変えた理由", "excerpt": "書の大量複製によって科学や思想がかつてない速さで広まりました。", "query": "活版印刷"},
        },
    },
    {
        "id": "time_dilation",
        "subject": "Physics",
        "illustration": "physics",
        "gradientClass": "from-[#E8EAF9] via-[#F2F3FC] to-[#FFFDF9]",
        "borderClass": "border-[#6F7BB9]/30 hover:border-[#6F7BB9]/60",
        "accent": "#3F4B88",
        "locales": {
            "en": {"title": "Why GPS clocks tick faster in orbit", "excerpt": "Special and general relativity bend time slightly differently at satellite altitude.", "query": "Time dilation"},
            "es": {"title": "Por qué el tiempo pasa distinto en órbita", "excerpt": "La relatividad explica cómo la velocidad y la gravedad alteran el ritmo de un reloj.", "query": "Relatividad general"},
            "fr": {"title": "Pourquoi le temps varie en orbite", "excerpt": "La relativité montre que vitesse et gravité modifient l'écoulement des secondes.", "query": "Relativité générale"},
            "de": {"title": "Warum Zeit in der Umlaufbahn anders läuft", "excerpt": "Relativitätstheorie erklärt, wie Gravitation und Tempo Atomuhren verschieben.", "query": "Allgemeine Relativitätstheorie"},
            "hi": {"title": "सापेक्षता और समय का बदलाव", "excerpt": "गुरुत्वाकर्षण और गति समय के बहने की रफ़्तार को सूक्ष्म रूप से बदलते हैं।", "query": "सापेक्षता का सिद्धांत"},
            "ja": {"title": "軌道上で時計の進み方が変わる理由", "excerpt": "相対性理論により、速度と重力の違いが時間の流れをずらします。", "query": "一般相対性理論"},
        },
    },
    {
        "id": "cryptography",
        "subject": "Computer Science",
        "illustration": "ai",
        "gradientClass": "from-[#DFEAF6] via-[#EFF4FB] to-[#FFFDF9]",
        "borderClass": "border-[#5E82AB]/30 hover:border-[#5E82AB]/60",
        "accent": "#33547A",
        "locales": {
            "en": {"title": "How public keys protect secret messages", "excerpt": "Asymmetric math lets strangers exchange encrypted data without sharing a password first.", "query": "Cryptography"},
            "es": {"title": "Cómo protege tus datos la criptografía", "excerpt": "Las claves públicas y privadas permiten comunicarse en privado por internet.", "query": "Criptografía"},
            "fr": {"title": "Comment la cryptographie protège nos données", "excerpt": "Les clés asymétriques sécurisent les échanges sans partager de mot de passe.", "query": "Cryptographie"},
            "de": {"title": "Wie Kryptographie Nachrichten schützt", "excerpt": "Asymmetrische Verfahren sichern digitale Kommunikation ohne geteiltes Geheimnis.", "query": "Kryptographie"},
            "hi": {"title": "कंप्यूटर विज्ञान और आधुनिक एन्क्रिप्शन", "excerpt": "एल्गोरिदम और गणितीय कुंजियों की मदद से डिजिटल जानकारी सुरक्षित रहती है।", "query": "कंप्यूटर विज्ञान"},
            "ja": {"title": "公開鍵暗号が秘密を守る仕組み", "excerpt": "数学の片方向性を活かし、事前に鍵を渡さず安全な通信を実現します。", "query": "暗号"},
        },
    },
    {
        "id": "crispr",
        "subject": "Biology",
        "illustration": "math",
        "gradientClass": "from-[#DDF1E5] via-[#EEF8F2] to-[#FFFDF9]",
        "borderClass": "border-[#5F9B76]/30 hover:border-[#5F9B76]/60",
        "accent": "#326B48",
        "locales": {
            "en": {"title": "How CRISPR edits genetic sequences", "excerpt": "Adapted from bacterial immune memory, guide RNA directs Cas9 to exact DNA addresses.", "query": "CRISPR"},
            "es": {"title": "Cómo edita el ADN la técnica CRISPR", "excerpt": "Una defensa bacteriana antigua se convirtió en una herramienta precisa de genética.", "query": "ADN"},
            "fr": {"title": "Comment CRISPR modifie l'ADN", "excerpt": "Une défense bactérienne naturelle est devenue un outil précis de biologie.", "query": "Acide désoxyribonucléique"},
            "de": {"title": "Wie CRISPR DNA präzise verändert", "excerpt": "Ein uralter Abwehrmechanismus von Bakterien revolutioniert die Genforschung.", "query": "Desoxyribonukleinsäure"},
            "hi": {"title": "डीएनए जीवन का कोड कैसे बनता है", "excerpt": "डीएनए हर जीवित कोशिका के भीतर विकास और कामकाज के निर्देश संभालता है।", "query": "डीएनए"},
            "ja": {"title": "DNAが生命の設計図になる仕組み", "excerpt": "二重らせん構造に刻まれた配列が、細胞のあらゆる働きを導きます。", "query": "デオキシリボ核酸"},
        },
    },
    {
        "id": "stoicism",
        "subject": "Philosophy",
        "illustration": "psychology",
        "gradientClass": "from-[#F7E8E1] via-[#FBF2EE] to-[#FFFDF9]",
        "borderClass": "border-[#C48E7A]/30 hover:border-[#C48E7A]/60",
        "accent": "#804C39",
        "locales": {
            "en": {"title": "What Stoicism teaches about control", "excerpt": "Separating what rests in your hands from what does not builds calmer judgment.", "query": "Stoicism"},
            "es": {"title": "Qué enseña el estoicismo sobre la calma", "excerpt": "Distinguir lo que controlamos de lo externo fortalece la serenidad diaria.", "query": "Estoicismo"},
            "fr": {"title": "Ce que le stoïcisme dit du contrôle", "excerpt": "Distinguer ce qui dépend de nous permet de traverser l'incertitude avec calme.", "query": "Stoïcisme"},
            "de": {"title": "Was die Stoa über Gelassenheit lehrt", "excerpt": "Die Trennung zwischen Beeinflussbarem und Äußerem sorgt für klaren Fokus.", "query": "Stoa"},
            "hi": {"title": "दर्शनशास्त्र और तर्क का विकास", "excerpt": "जीवन, ज्ञान और नैतिकता से जुड़े मूल प्रश्नों पर सदियों का चिंतन।", "query": "दर्शनशास्त्र"},
            "ja": {"title": "ストア派が語る心の落ち着き方", "excerpt": "自分で変えられることとそうでないことを分ける知恵が、判断を整えます。", "query": "ストア派"},
        },
    },
    {
        "id": "silk_road",
        "subject": "History",
        "illustration": "economics",
        "gradientClass": "from-[#F7ECC8] via-[#FCF6E1] to-[#FFFDF9]",
        "borderClass": "border-[#C5A040]/30 hover:border-[#C5A040]/60",
        "accent": "#785C16",
        "locales": {
            "en": {"title": "How the Silk Road connected empires", "excerpt": "Caravans traded paper, spices, astronomy, and ideas across Asia and the Mediterranean.", "query": "Silk Road"},
            "es": {"title": "Cómo la Ruta de la Seda unió imperios", "excerpt": "Caravanas intercambiaron papel, especias, ciencia e ideas entre continentes.", "query": "Ruta de la seda"},
            "fr": {"title": "Comment la route de la soie a lié le monde", "excerpt": "Les caravanes ont fait voyager épices, papier et savoirs entre l'Asie et l'Europe.", "query": "Route de la soie"},
            "de": {"title": "Wie die Seidenstraße Welten verband", "excerpt": "Handelskarawanen tauschten Güter, Ideen und Erfindungen über Kontinente hinweg.", "query": "Seidenstraße"},
            "hi": {"title": "रेशम मार्ग और प्राचीन व्यापार", "excerpt": "सदियों तक इस मार्ग ने एशिया और यूरोप के बीच संस्कृति और व्यापार को जोड़ा।", "query": "रेशम मार्ग"},
            "ja": {"title": "シルクロードが結んだ東西の知恵", "excerpt": "交易路を通じて紙や天文学、芸術がユーラシア全体へ広がりました。", "query": "シルクロード"},
        },
    },
    {
        "id": "prime_numbers",
        "subject": "Mathematics",
        "illustration": "math",
        "gradientClass": "from-[#EAE3F7] via-[#F4EFFB] to-[#FFFDF9]",
        "borderClass": "border-[#8A75B8]/25 hover:border-[#8A75B8]/55",
        "accent": "#5D4B8C",
        "locales": {
            "en": {"title": "Why prime numbers are math's atoms", "excerpt": "Every whole number factors uniquely into primes—and they secure digital banking too.", "query": "Prime number"},
            "es": {"title": "Por qué los números primos son únicos", "excerpt": "Son los bloques indivisibles de la aritmética y la base de la seguridad digital.", "query": "Número primo"},
            "fr": {"title": "Pourquoi les nombres premiers sont essentiels", "excerpt": "Ils forment les briques des entiers et protègent nos transactions en ligne.", "query": "Nombre premier"},
            "de": {"title": "Warum Primzahlen Atome der Mathematik sind", "excerpt": "Jede natürliche Zahl lässt sich eindeutig in Primfaktoren zerlegen.", "query": "Primzahl"},
            "hi": {"title": "अभाज्य संख्याएँ क्यों ख़ास हैं?", "excerpt": "ये गणित की मूल इकाइयाँ हैं जो डिजिटल सुरक्षा में भी काम आती हैं।", "query": "अभाज्य संख्या"},
            "ja": {"title": "素数が数の原子と呼ばれる理由", "excerpt": "あらゆる整数は素数の積に一意に分解でき、暗号技術も支えています。", "query": "素数"},
        },
    },
    {
        "id": "cognitive_dissonance",
        "subject": "Psychology",
        "illustration": "psychology",
        "gradientClass": "from-[#FBE2E5] via-[#FDF0F2] to-[#FFFDF9]",
        "borderClass": "border-[#C77E89]/30 hover:border-[#C77E89]/60",
        "accent": "#8C424E",
        "locales": {
            "en": {"title": "Why conflicting beliefs feel uneasy", "excerpt": "Cognitive dissonance nudges us to rationalize actions or update our convictions.", "query": "Cognitive dissonance"},
            "es": {"title": "Qué es la disonancia cognitiva", "excerpt": "La tensión entre dos creencias opuestas impulsa cambios de actitud o excusas.", "query": "Disonancia cognitiva"},
            "fr": {"title": "Comprendre la dissonance cognitive", "excerpt": "La tension entre nos actes et nos idées pousse à réajuster nos croyances.", "query": "Disonance cognitive"},
            "de": {"title": "Warum innere Widersprüche uns stressen", "excerpt": "Kognitive Dissonanz erklärt, warum wir Entscheidungen oft nachträglich schönreden.", "query": "Kognitive Dissonanz"},
            "hi": {"title": "नींद और मस्तिष्क की याददाश्त", "excerpt": "गहरी नींद के दौरान मस्तिष्क दिन भर की जानकारी को लंबे समय के लिए सहेजता है।", "query": "मनोविज्ञान"},
            "ja": {"title": "矛盾する考えが不快に感じる理由", "excerpt": "認知的不協和は、行動と考え方を一致させようとする心理的な働きです。", "query": "認知的不協和"},
        },
    },
    {
        "id": "quantum_entanglement",
        "subject": "Physics",
        "illustration": "physics",
        "gradientClass": "from-[#E4ECFA] via-[#F0F4FC] to-[#FFFDF9]",
        "borderClass": "border-[#6680B8]/30 hover:border-[#6680B8]/60",
        "accent": "#364F84",
        "locales": {
            "en": {"title": "What makes quantum particles entangled?", "excerpt": "Linked quantum states stay correlated across distance in ways classical physics cannot.", "query": "Quantum entanglement"},
            "es": {"title": "Qué es el entrelazamiento cuántico", "excerpt": "Dos partículas vinculadas comparten estados correlacionados sin importar la distancia.", "query": "Entrelazamiento cuántico"},
            "fr": {"title": "Qu'est-ce que l'intrication quantique ?", "excerpt": "Deux particules liées conservent des propriétés corrélées à grande distance.", "query": "Intrication quantique"},
            "de": {"title": "Was bedeutet Quantenverschränkung?", "excerpt": "Verschränkte Teilchen bleiben über weite Strecken eng miteinander korreliert.", "query": "Quantenverschränkung"},
            "hi": {"title": "गुरुत्वाकर्षण ब्रह्मांड को कैसे बाँधता है", "excerpt": "ग्रहों की कक्षाओं से लेकर तारों के बनने तक गुरुत्वाकर्षण हर जगह कार्य करता है।", "query": "गुरुत्वाकर्षण"},
            "ja": {"title": "量子もつれとはどんな現象？", "excerpt": "結びついた粒子の状態が、距離を隔てても強い相関を保つ不思議な性質です。", "query": "量子もつれ"},
        },
    },
    {
        "id": "alexandria_library",
        "subject": "History",
        "illustration": "discover",
        "gradientClass": "from-[#F5E9D3] via-[#FAF3E6] to-[#FFFDF9]",
        "borderClass": "border-[#B8955A]/30 hover:border-[#B8955A]/60",
        "accent": "#725525",
        "locales": {
            "en": {"title": "Inside the ancient Library of Alexandria", "excerpt": "Scholars gathered papyrus scrolls from across the Mediterranean to map human knowledge.", "query": "Library of Alexandria"},
            "es": {"title": "La antigua Biblioteca de Alejandría", "excerpt": "Reunió miles de papiros para concentrar la ciencia y la literatura de su época.", "query": "Biblioteca de Alejandría"},
            "fr": {"title": "La bibliothèque antique d'Alexandrie", "excerpt": "Elle rassemblait des savants et des rouleaux venus de tout le bassin méditerranéen.", "query": "Bibliothèque d'Alexandrie"},
            "de": {"title": "Die Bibliothek von Alexandria", "excerpt": "Gelehrte sammelten antike Schriftrollen, um das Wissen ihrer Zeit zu bewahren.", "query": "Bibliothek von Alexandria"},
            "hi": {"title": "अलेक्जेंड्रिया का प्राचीन पुस्तकालय", "excerpt": "प्राचीन विश्व का सबसे प्रसिद्ध ज्ञान केंद्र जहाँ अनगिनत ग्रंथ सहेजे गए थे।", "query": "अलेक्जेंड्रिया का पुस्तकालय"},
            "ja": {"title": "古代アレクサンドリア図書館の姿", "excerpt": "地中海各地の書物を集め、当時の学問と科学の中心地となりました。", "query": "アレクサンドリア図書館"},
        },
    },
    {
        "id": "fibonacci",
        "subject": "Mathematics",
        "illustration": "math",
        "gradientClass": "from-[#E5F2EA] via-[#F2F9F4] to-[#FFFDF9]",
        "borderClass": "border-[#639A79]/30 hover:border-[#639A79]/60",
        "accent": "#35684A",
        "locales": {
            "en": {"title": "Where Fibonacci spirals appear in nature", "excerpt": "Adding the previous two numbers produces patterns seen in pinecones and sunflowers.", "query": "Fibonacci sequence"},
            "es": {"title": "La sucesión de Fibonacci en la naturaleza", "excerpt": "Sumar los dos términos previos explica espirales en girasoles y piñas.", "query": "Sucesión de Fibonacci"},
            "fr": {"title": "La suite de Fibonacci dans la nature", "excerpt": "Cette progression simple dessine les spirales des tournesols et des pommes de pin.", "query": "Suite de Fibonacci"},
            "de": {"title": "Fibonacci-Spiralen in der Natur", "excerpt": "Die Summe der zwei Vorgängerzahlen taucht in Sonnenblumen und Tannenzapfen auf.", "query": "Fibonacci-Folge"},
            "hi": {"title": "शून्य की खोज और गणित में क्रांति", "excerpt": "शून्य के विचार ने स्थानीय मान प्रणाली और आधुनिक गणना को संभव बनाया।", "query": "शून्य"},
            "ja": {"title": "自然に隠れたフィボナッチ数列", "excerpt": "前の2数を足す単純な規則が、ひまわりの種のらせん模様に現れます。", "query": "フィボナッチ数"},
        },
    },
    {
        "id": "neutron_star",
        "subject": "Physics",
        "illustration": "physics",
        "gradientClass": "from-[#EDE4F6] via-[#F5F0FA] to-[#FFFDF9]",
        "borderClass": "border-[#8D6FB0]/30 hover:border-[#8D6FB0]/60",
        "accent": "#5F4380",
        "locales": {
            "en": {"title": "How dense is a neutron star?", "excerpt": "A teaspoon of neutron-star matter weighs billions of tons inside a city-sized sphere.", "query": "Neutron star"},
            "es": {"title": "Qué tan densa es una estrella de neutrones", "excerpt": "Masa mayor que la del Sol comprimida en una esfera de pocos kilómetros.", "query": "Estrella de neutrones"},
            "fr": {"title": "Quelle est la densité d'une étoile à neutrons ?", "excerpt": "Plus massive que le Soleil, elle tient pourtant dans une sphère de la taille d'une ville.", "query": "Étoile à neutrons"},
            "de": {"title": "Wie dicht ist ein Neutronenstern?", "excerpt": "Mehr Masse als unsere Sonne, zusammengepresst auf wenige Kilometer Durchmesser.", "query": "Neutronenstern"},
            "hi": {"title": "सूर्य कैसे ऊर्जा पैदा करता है?", "excerpt": "सूर्य के केंद्र में नाभिकीय संलयन से अपार प्रकाश और ऊष्मा निकलती है।", "query": "सूर्य"},
            "ja": {"title": "中性子星が桁違いに高密度な理由", "excerpt": "太陽以上の質量が都市ほどの球体に圧縮された極限の天体です。", "query": "中性子星"},
        },
    },
]


def _shuffle(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    copy = list(items)
    for i in range(len(copy) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        copy[i], copy[j] = copy[j], copy[i]
    return copy


def select_featured_topics(
    *,
    language: str = "en",
    explicit_interests: list[str] | None = None,
    excluded_subjects: list[str] | None = None,
    limit: int = 6,
) -> tuple[str, list[dict[str, Any]]]:
    lang = (language or "en").strip().lower()[:2]
    if lang not in SUPPORTED_LANGUAGES:
        lang = "en"

    excluded_lower = {s.strip().lower() for s in (excluded_subjects or []) if s.strip()}
    explicit_lower = {s.strip().lower() for s in (explicit_interests or []) if s.strip()}

    eligible = [item for item in FEATURED_TOPIC_POOL if item["subject"].lower() not in excluded_lower]
    pool = eligible if len(eligible) >= limit else FEATURED_TOPIC_POOL

    shuffled = _shuffle(pool)
    matched = [item for item in shuffled if item["subject"].lower() in explicit_lower]
    others = [item for item in shuffled if item["subject"].lower() not in explicit_lower]
    picked = _shuffle([*matched[:2], *others])[:limit]

    items: list[dict[str, Any]] = []
    for item in picked:
        localized = item["locales"].get(lang) or item["locales"]["en"]
        items.append(
            {
                "id": item["id"],
                "subject": item["subject"],
                "title": localized["title"],
                "excerpt": localized["excerpt"],
                "topicQuery": localized["query"],
                "gradientClass": item["gradientClass"],
                "borderClass": item["borderClass"],
                "accent": item["accent"],
                "illustration": item["illustration"],
            }
        )
    return lang, items
