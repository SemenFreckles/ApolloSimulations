export interface EngineInfo {
  engine: string;
  needsCrossOriginIsolation: boolean;
}

export interface EngineSample {
  path: string;
  /** Text content for html/js/json files (may be truncated). */
  text?: string;
}

/** Best-effort engine detection from file names and the text of html/js files. */
export function detectEngine(files: EngineSample[]): EngineInfo {
  const paths = files.map((f) => f.path.toLowerCase());
  const text = files.map((f) => f.text ?? "").join("\n");
  const has = (re: RegExp) => paths.some((p) => re.test(p));

  let engine = "HTML5";
  if (has(/\.unityweb$|(^|\/)build\/.*\.(loader|framework)\.js(\.(br|gz))?$/) || /createUnityInstance|UnityLoader\.instantiate/.test(text)) {
    engine = "Unity";
  } else if (has(/\.pck$/) || /GODOT_CONFIG|new Engine\(GODOT|godot\.wasm/i.test(text)) {
    engine = "Godot";
  } else if (/GameMaker|gml_Script|GM_html5|g_pBuiltIn/.test(text)) {
    engine = "GameMaker";
  } else if (has(/c[23]runtime\.js$|(^|\/)scripts\/c3main\.js$/) || /cr_createRuntime|C3_RegisterSW/.test(text)) {
    engine = "Construct";
  } else if (has(/\.p8(\.png)?$/) || /pico8_gpio|_cartdat|PICO-8/.test(text)) {
    engine = "PICO-8";
  } else if (has(/playcanvas[^/]*\.js$/) || /pc\.Application|pc\.AppBase/.test(text)) {
    engine = "PlayCanvas";
  } else if (has(/phaser[^/]*\.js$/) || /new Phaser\.Game|Phaser\.AUTO/.test(text)) {
    engine = "Phaser";
  } else if (has(/three[^/]*\.js$/) || /THREE\.WebGLRenderer|from ["']three["']/.test(text)) {
    engine = "Three.js";
  } else if (has(/pixi[^/]*\.js$/) || /PIXI\.Application/.test(text)) {
    engine = "PixiJS";
  }

  const needsCrossOriginIsolation =
    /new\s+SharedArrayBuffer\b|crossOriginIsolated|"ensureCrossOriginIsolationHeaders"\s*:\s*true|GODOT_THREADS_ENABLED\s*=\s*true|PTHREAD_POOL_SIZE|pthread_create/.test(text) ||
    has(/\.worker\.js$/) && engine !== "HTML5";

  return { engine, needsCrossOriginIsolation };
}
