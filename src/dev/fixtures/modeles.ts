import type {
  AuxModel,
  EngineState,
  KnownPerson,
  LocalTextModel,
  ModelBenchmark,
  ModelInfo,
  TextModelStatus,
} from "@/bindings";

/** Language lists of the real catalog, for the counts the cards say. */
const EUROPE =
  "en de fr es it pt ru uk hr sl lv lt et fi sv da nl pl cs sk hu ro bg el mt".split(
    " ",
  );
const CENT =
  "af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu haw ha he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo yue zh".split(
    " ",
  );

/** The catalog's measurements: errors in fr and en, speeds cpu and GPU. */
const mesures = (
  fr: number | null,
  en: number,
  cpu: number,
  carte: number,
): ModelBenchmark => ({
  error_by_language: fr === null ? { en } : { fr, en },
  realtime_cpu: cpu,
  realtime_accelerated: carte,
});

const model = (
  id: string,
  name: string,
  size_mb: number,
  downloaded: boolean,
  recommended = false,
  languages = ["fr", "en"],
  benchmark: ModelBenchmark | null = null,
): ModelInfo => ({
  id,
  name,
  description: "",
  filename: `${id}.gguf`,
  // The repo of the real catalog (@handy-computer/models): onboarding joins on it.
  source: {
    HuggingFace: { repo_id: `handy-computer/${id}-gguf`, revision: "main" },
  },
  size_mb,
  is_downloaded: downloaded,
  is_downloading: false,
  partial_size: 0,
  accuracy_score: 0.8,
  speed_score: 0.7,
  supports_translation: false,
  is_recommended: recommended,
  supported_languages: languages,
  supports_language_selection: true,
  is_custom: false,
  supports_streaming: false,
  supports_language_detection: true,
  benchmark,
});

type Entree = readonly [
  id: string,
  nom: string,
  taille: number,
  telecharge: boolean,
  langues?: string[],
  benchmark?: ModelBenchmark,
];

/** Ids, sizes and measurements of the real catalog. */
const catalogue: readonly Entree[] = [
  [
    "canary-1b-v2",
    "Canary 1B v2",
    1091,
    true,
    EUROPE,
    mesures(5.09, 4.47, 8.33, 14.13),
  ],
  [
    "parakeet-ultra",
    "Parakeet Ultra",
    706,
    false,
    EUROPE,
    mesures(4.66, 4.26, 13.29, 23),
  ],
  [
    "canary-180m-flash",
    "Canary 180M Flash",
    208,
    false,
    ["en", "de", "es", "fr"],
    mesures(8.53, 5.98, 21.73, 33.09),
  ],
  [
    "whisper-large-v3-turbo",
    "Whisper Large v3 Turbo",
    845,
    false,
    CENT,
    mesures(5.51, 4.38, 1.43, 3.1),
  ],
  [
    "cohere-transcribe-03-2026",
    "Cohere Transcribe",
    2298,
    false,
    "en fr de es it pt nl pl el ar ja zh vi ko".split(" "),
    mesures(5.23, 5.08, 4.31, 8.1),
  ],
  [
    "whisper-medium",
    "Whisper Medium",
    793,
    false,
    CENT.slice(0, 99),
    mesures(8.07, 4.64, 1.93, 4.09),
  ],
  ["Voxtral-Mini-4B-Realtime-2602", "Voxtral Mini 4B Realtime", 4300, false],
  ["whisper-small", "Whisper Small", 480, false],
  [
    "parakeet-unified-en-0.6b",
    "Parakeet Unified English 0.6B",
    697,
    false,
    ["en"],
    mesures(null, 3.99, 13.96, 25.28),
  ],
];

/** Recommended by the catalog (`KLYTHI_RANKING`); the last hears English only. */
const RECOMMANDES: string[] = [
  "parakeet-ultra",
  "canary-180m-flash",
  "whisper-large-v3-turbo",
  "cohere-transcribe-03-2026",
  "parakeet-unified-en-0.6b",
];

/**
 * `?accueil`: a first launch, nothing on disk yet. `?premiermodele` too, and
 * the app opens on the step that offers a model (`PremierModele`).
 */
export const premierLancement = () =>
  typeof location !== "undefined" &&
  (location.search.includes("accueil") ||
    new URLSearchParams(location.search).has("premiermodele"));

/** `set_active_model` since the page loaded: it wins, as in Rust. */
let choisi: string | null = null;
export const choisirModele = (id: string) => {
  choisi = id;
};

/** The model chosen; on a first launch, its first download, or none. */
export const modeleCourant = () =>
  choisi ??
  (premierLancement() ? ([...telecharges][0] ?? "") : MODELE_COURANT);

/** Models finished downloading since the page loaded (the mock's own state). */
const telecharges = new Set<string>();
export const marquerTelecharge = (id: string) => telecharges.add(id);
export const oublierTelecharge = (id: string) => telecharges.delete(id);

/** `?plateforme=macos`: the speech recognition of macOS, built in. */
const reconnaissanceMacos = (): ModelInfo[] =>
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("plateforme") === "macos"
    ? [
        {
          ...model("apple-speech", "macOS speech recognition", 0, true),
          filename: "klythi-native://apple-speech",
          source: "System",
          supports_language_detection: false,
        },
      ]
    : [];

export const modelesSimules = (): ModelInfo[] => [
  ...catalogue.map(([id, nom, taille, base, langues, mesure]) =>
    model(
      id,
      nom,
      taille,
      (base && !premierLancement()) || telecharges.has(id),
      RECOMMANDES.includes(id),
      langues,
      mesure ?? null,
    ),
  ),
  ...reconnaissanceMacos(),
];

export const MODELE_COURANT = "canary-1b-v2";

/**
 * `get_engine_state`: no model at a first launch (`?accueil`) or under
 * `?reunions=sanstranscription`, a load that failed under `?moteur=echec`,
 * otherwise ready with the current model.
 */
export const engineState = (): EngineState => {
  if (
    (premierLancement() && telecharges.size === 0) ||
    location.search.includes("reunions=sanstranscription")
  )
    return { status: { state: "missing" }, model_name: null };
  if (location.search.includes("moteur=echec")) {
    return {
      status: { state: "failed", message: "Failed to load the model file" },
      model_name: "Canary 1B v2",
    };
  }
  return { status: { state: "ready" }, model_name: "Canary 1B v2" };
};

export const localTextModels: LocalTextModel[] = [
  {
    id: "gemma-4-E2B-it-Q4_0.gguf",
    label: "Gemma 4 E2B",
    size_bytes: 3_100_000_000,
    installed: true,
    downloading: false,
    selected: true,
  },
  {
    id: "Qwen3-1.7B-Q4_K_M.gguf",
    label: "Qwen3 1,7B",
    size_bytes: 1_100_000_000,
    installed: false,
    downloading: false,
    selected: false,
  },
  {
    id: "gemma-4-E4B-it-Q4_0.gguf",
    label: "Gemma 4 E4B",
    size_bytes: 5_000_000_000,
    installed: false,
    downloading: false,
    selected: false,
  },
];

export const textModelStatus: TextModelStatus = {
  source: "local",
  model: "Gemma 4 E2B",
  problem: null,
  server: { state: "stopped" },
};

export const auxModels: AuxModel[] = [
  {
    id: "model.onnx",
    label: "Segmentation des voix (pyannote 3.0)",
    size_bytes: 5_992_913,
    installed: false,
    downloading: false,
  },
  {
    id: "campplus.onnx",
    label: "Empreinte des voix (CAM++)",
    size_bytes: 29_596_979,
    installed: false,
    downloading: false,
  },
];

export const knownPeople: KnownPerson[] = [
  { name: "Camille", samples: 3, last_heard: "2026-11-20T09:00:00Z" },
];
