/**
 * Textos de la interfaz en español e inglés. Se cambia con la tecla [i]
 * o al arrancar con --lang es|en.
 */

export type Lang = "es" | "en"

type Dict = Record<string, string>

const es: Dict = {
  "app.tagline": "encuentra tus dispositivos siguiendo la señal",

  "splash.radio": "desplegando la radio…",
  "splash.scan": "buscando dispositivos…",
  "splash.found": "{n} dispositivos a la vista",
  "splash.skip": "cualquier tecla para empezar",
  "splash.back": "esc para volver",

  "settings.intro": "Ver la portada",
  "bt.demo": "SIMULADO",
  "bt.unknown": "desconocido",
  "bt.resetting": "reiniciando",
  "bt.unsupported": "no soportado",
  "bt.unauthorized": "SIN PERMISO",
  "bt.poweredOff": "APAGADO",
  "bt.poweredOn": "ACTIVO",
  "bt.unauthorized.hint":
    "Activa tu terminal en Ajustes del Sistema → Privacidad y seguridad → Bluetooth",
  "bt.poweredOff.hint": "Enciende el Bluetooth del Mac",

  "link.live": "ENLACE ACTIVO",
  "link.passive": "SOLO ANUNCIOS",
  "coach.silent": "Sin lecturas. Despierta el dispositivo o vuelve con Esc.",
  "link.classic": "ENLACE CLÁSICO",
  "link.down": "SIN ENLACE",

  "band.armsReach": "AL ALCANCE DE LA MANO",
  "band.sameTable": "misma mesa",
  "band.sameRoom": "misma habitación",
  "band.far": "lejos o tras algo",
  "band.veryFar": "muy lejos o apantallado",

  "trend.warmer": "▲ TE ACERCAS",
  "trend.colder": "▼ TE ALEJAS",
  "trend.steady": "─ ESTABLE",
  "trend.unknown": "· SIN DATOS",

  "source.link": "enlace",
  "source.advert": "anuncio",
  "source.classic": "clásico",

  "survey.title": "DISPOSITIVOS CERCANOS",
  "survey.prompt": "¿Ves el tuyo? Elígelo con j/k y cázalo con ⏎",
  "survey.section.anon": "anónimos · {n}",
  "survey.section.anonHint": "sin nombre anunciado",
  "survey.col.name": "DISPOSITIVO",
  "survey.col.rssi": "dBm",
  "survey.col.signal": "SEÑAL",
  "survey.col.source": "FUENTE",
  "survey.col.trend": "PICO",
  "survey.empty.1": "Escaneando…",
  "survey.empty.2": "Los dispositivos aparecen según emiten anuncios.",
  "survey.empty.3": "Los emparejados salen aunque no emitan.",
  "survey.count": "{n} dispositivos · bluetooth {bt}",

  "hunt.nosignal": "SIN SEÑAL RECIENTE — muévete despacio y espera",

  "coach.idle": "Camina despacio en cualquier dirección — yo te guío",
  "coach.approach.warmer": "¡Buen rumbo! La señal sube, sigue así",
  "coach.approach.colder": "Se enfría — date la vuelta y prueba por donde viniste",
  "coach.approach.steady": "La señal no cambia — gira 90° y da unos pasos",
  "coach.hone.warmer": "¡Muy cerca! Pasos cortos, muy despacio",
  "coach.hone.colder": "Te pasaste — vuelve despacito",
  "coach.hone.steady": "Está en esta zona — muévete medio metro y para a escuchar",
  "coach.found": "¡SEÑAL MUY FUERTE!",
  "coach.found.sub": "Busca cerca. Revisa los cojines, los bolsillos y debajo de los papeles.",
  "coach.lost": "Señal perdida",
  "coach.lost.sub": "Vuelve sobre tus pasos hasta recuperar la señal",
  "coach.meters.b0": "a mano · ~1 m",
  "coach.meters.b1": "misma mesa · ~2-3 m",
  "coach.meters.b2": "misma habitación · ~5-8 m",
  "coach.meters.b3": "lejos · ~10 m",
  "coach.meters.b4": "muy lejos · 10+ m",
  "hunt.freshAgo": "hace {s}s",
  "hunt.elapsed": "{m}:{s}",
  "hunt.sound": "sonido",
  "hunt.sound.on": "SONIDO: SÍ",
  "hunt.sound.off": "SONIDO: NO",
  "hunt.hint": "Observa la tendencia durante varios segundos. Una pared puede atenuar la señal.",

  "footer.survey": "[j/k] elegir   [⏎] cazar   [o] opciones   [i] idioma   [?] ayuda   [q] salir",
  "footer.hunt": "[esc] volver   [s] sonido   [o] opciones   [?] ayuda   [q] salir",

  "key.select": "elegir",
  "key.hunt": "cazar",
  "key.back": "volver",
  "key.sound": "sonido",
  "key.options": "opciones",
  "key.lang": "idioma",
  "key.help": "ayuda",
  "key.quit": "salir",

  "help.title": "AYUDA",
  "help.1": "La fuerza de la señal en dBm orienta sobre la proximidad.",
  "help.2": "   −45 o más  →  al alcance de la mano",
  "help.3": "   −60        →  misma mesa",
  "help.4": "   −72        →  misma habitación",
  "help.5": "   −85        →  lejos, o detrás de algo",
  "help.6": "Camina despacio y sigue la flecha de tendencia.",
  "help.7": "Con [s], clics cada vez más rápidos al acercarte.",
  "help.8": "El silencio significa señal vieja, no que el dispositivo no esté.",
  "help.9": "Muros, metal y cuerpos atenúan la señal: es orientativo.",
  "help.10": "[o] opciones: idioma, sonido, tema, anónimos, redacción.",

  "settings.title": "OPCIONES",
  "settings.lang": "Idioma",
  "settings.sound": "Sonido (clics de caza)",
  "settings.theme": "Tema",
  "settings.showUnnamed": "Mostrar anónimos (solo UUID)",
  "settings.redact": "Ocultar nombres e ID",
  "settings.hint": "[j/k] elegir   [⏎] cambiar   [esc] cerrar",
  "settings.on": "sí",
  "settings.off": "no",
  "redact.device": "dispositivo",

  "error.helperMissing": "No encuentro el helper Swift en {path}",
  "error.helperHint": "Compílalo con:  bun run build:helper",
  "error.helperDied": "Se interrumpió la radio. Ejecuta ./start.sh --doctor",

  "demo.banner": "MODO DEMO — datos simulados, no hay radio",

  startup: "Iniciando…",
  "coach.wait": "Esperando la primera lectura…",
  "survey.denied": "Sin acceso a la radio. Para probar sin permisos, usa ./start.sh --demo",
  "survey.wait": "Esperando a que Bluetooth esté disponible…",
  "survey.hidden": "Hay dispositivos sin nombre. Activa Mostrar anónimos en Opciones [o].",
  "bt.unknown.hint": "Si aparece un aviso, permite a tu terminal usar Bluetooth.",
  "bt.resetting.hint": "La radio se está reiniciando. La lista se actualizará sola.",
  "bt.unsupported.hint": "Este equipo no admite Bluetooth. Puedes probar ./start.sh --demo",
  "redact.tag": "PRIVADO",
  "hunt.sound.demo": "DEMO SIN AUDIO",
  "error.platform": "La radio requiere macOS 13 o posterior. Prueba ./start.sh --demo",
  "error.deps": "Faltan dependencias. Ejecuta ./install.sh o ./install.sh --demo",
  "error.tty": "Abre una terminal interactiva o usa ./start.sh --doctor",
  "error.config": "No se pudieron guardar las opciones. Cambios solo para esta sesión.",
  "error.start": "Fallo al iniciar la interfaz o la radio. Ejecuta ./start.sh --doctor",
  "doctor.ready": "✓ Helper disponible. Permisos y señal sin comprobar.",
}

const en: Dict = {
  "app.tagline": "find your devices by following the signal",

  "splash.radio": "warming up the radio…",
  "splash.scan": "scanning for devices…",
  "splash.found": "{n} devices in sight",
  "splash.skip": "press any key to start",
  "splash.back": "esc to go back",

  "settings.intro": "Show the intro",
  "bt.demo": "SIMULATED",
  "bt.unknown": "unknown",
  "bt.resetting": "resetting",
  "bt.unsupported": "unsupported",
  "bt.unauthorized": "NO PERMISSION",
  "bt.poweredOff": "OFF",
  "bt.poweredOn": "ON",

  "bt.unauthorized.hint": "Allow your terminal in System Settings → Privacy & Security → Bluetooth",
  "bt.poweredOff.hint": "Turn the Mac's Bluetooth on",

  "link.live": "LIVE LINK",
  "link.passive": "ADVERTS ONLY",
  "coach.silent": "No readings yet. Wake the device or go back with Esc.",
  "link.classic": "CLASSIC LINK",
  "link.down": "LINK DOWN",

  "band.armsReach": "ARM'S REACH",
  "band.sameTable": "same table",
  "band.sameRoom": "same room",
  "band.far": "far / behind something",
  "band.veryFar": "very far or shielded",

  "trend.warmer": "▲ WARMER",
  "trend.colder": "▼ COLDER",
  "trend.steady": "─ STEADY",
  "trend.unknown": "· NO DATA",

  "source.link": "link",
  "source.advert": "advert",
  "source.classic": "classic",

  "survey.title": "NEARBY DEVICES",
  "survey.prompt": "See yours? Pick it with j/k and hunt it with ⏎",
  "survey.section.anon": "unnamed · {n}",
  "survey.section.anonHint": "no name advertised",
  "survey.col.name": "DEVICE",
  "survey.col.rssi": "dBm",
  "survey.col.signal": "SIGNAL",
  "survey.col.source": "SOURCE",
  "survey.col.trend": "PEAK",
  "survey.empty.1": "Scanning…",
  "survey.empty.2": "Devices appear as they broadcast advertisements.",
  "survey.empty.3": "Paired ones show up even when silent.",
  "survey.count": "{n} devices · bluetooth {bt}",

  "hunt.nosignal": "NO RECENT SIGNAL — walk slowly and wait",

  "coach.idle": "Walk slowly in any direction — I'll guide you",
  "coach.approach.warmer": "Good heading! Signal is rising, keep going",
  "coach.approach.colder": "Getting colder — turn around and retrace",
  "coach.approach.steady": "No change — turn 90° and take a few steps",
  "coach.hone.warmer": "Very close! Short steps, very slowly",
  "coach.hone.colder": "You passed it — come back slowly",
  "coach.hone.steady": "It's in this area — move half a metre and stop to listen",
  "coach.found": "VERY STRONG SIGNAL!",
  "coach.found.sub": "Look nearby. Check cushions, pockets and under papers.",
  "coach.lost": "Signal lost",
  "coach.lost.sub": "Retrace your steps until the signal returns",
  "coach.meters.b0": "arm's reach · ~1 m",
  "coach.meters.b1": "same table · ~2-3 m",
  "coach.meters.b2": "same room · ~5-8 m",
  "coach.meters.b3": "far · ~10 m",
  "coach.meters.b4": "very far · 10+ m",
  "hunt.freshAgo": "{s}s ago",
  "hunt.elapsed": "{m}:{s}",
  "hunt.sound": "sound",
  "hunt.sound.on": "SOUND: ON",
  "hunt.sound.off": "SOUND: OFF",
  "hunt.hint": "Watch the trend for several seconds. Walls can weaken the signal.",

  "footer.survey": "[j/k] select   [⏎] hunt   [o] options   [i] language   [?] help   [q] quit",
  "footer.hunt": "[esc] back   [s] sound   [o] options   [?] help   [q] quit",

  "help.title": "HELP",
  "help.1": "Signal strength in dBm gives a rough sense of proximity.",
  "help.2": "   −45 or higher  →  arm's reach",
  "help.3": "   −60            →  same table",
  "help.4": "   −72            →  same room",
  "help.5": "   −85            →  far, or behind something",
  "help.6": "Walk slowly and follow the trend arrow.",
  "help.7": "With [s], clicks speed up as you get closer.",
  "help.8": "Silence means a stale signal, not that the device is gone.",
  "help.9": "Walls, metal and bodies attenuate the signal: use it as a guide.",
  "help.10": "[o] options: language, sound, theme, unnamed, redaction.",

  "settings.title": "OPTIONS",
  "settings.lang": "Language",
  "settings.sound": "Sound (hunt clicks)",
  "settings.theme": "Theme",
  "settings.showUnnamed": "Show unnamed (UUID only)",
  "settings.redact": "Hide names and IDs",
  "settings.hint": "[j/k] select   [⏎] change   [esc] close",
  "settings.on": "on",
  "settings.off": "off",
  "redact.device": "device",

  "error.helperMissing": "Swift helper not found at {path}",
  "error.helperHint": "Build it with:  bun run build:helper",
  "error.helperDied": "Radio stopped. Run ./start.sh --doctor",

  "demo.banner": "DEMO MODE — simulated data, no radio",

  startup: "Starting…",
  "coach.wait": "Waiting for the first reading…",
  "survey.denied": "Radio access denied. Try ./start.sh --demo without permissions.",
  "survey.wait": "Waiting for Bluetooth…",
  "survey.hidden": "Unnamed devices hidden. Enable Show unnamed in Options [o].",
  "bt.unknown.hint": "If prompted, allow your terminal to use Bluetooth.",
  "bt.resetting.hint": "Bluetooth is restarting. The list will refresh automatically.",
  "bt.unsupported.hint": "Bluetooth is unsupported. Try ./start.sh --demo",
  "redact.tag": "PRIVATE",
  "hunt.sound.demo": "SILENT DEMO",
  "error.platform": "The radio requires macOS 13 or later. Try ./start.sh --demo",
  "error.deps": "Missing dependencies. Run ./install.sh or ./install.sh --demo",
  "error.tty": "Use an interactive terminal or run ./start.sh --doctor",
  "error.config": "Could not save options. Changes apply to this session only.",
  "error.start": "Unable to start the interface or radio. Run ./start.sh --doctor",
  "doctor.ready": "✓ Helper available. Permissions and signal untested.",
}

const dicts: Record<Lang, Dict> = { es, en }

export class I18n {
  lang: Lang

  constructor(lang: Lang) {
    this.lang = lang
  }

  kind(raw: string): string {
    if (this.lang === "es") return raw
    const types: Dict = {
      auriculares: "headphones",
      reloj: "watch",
      teclado: "keyboard",
      ratón: "mouse",
      teléfono: "phone",
      pulsera: "fitness band",
      "teclado (emparejado)": "paired keyboard",
    }
    const key = raw.toLowerCase()
    return Object.hasOwn(types, key) ? types[key]! : raw
  }

  toggle(): void {
    this.lang = this.lang === "es" ? "en" : "es"
  }

  t(key: string, params?: Record<string, string | number>): string {
    let s = dicts[this.lang][key] ?? dicts.en[key] ?? key
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        s = s.replaceAll(`{${k}}`, () => String(v))
      }
    }
    return s
  }
}

/** Idioma inicial: --lang, o el del entorno, o español. */
export function detectLang(flag?: string): Lang {
  if (flag === "es" || flag === "en") return flag
  const env = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || "es"
  return /^es(?:$|[_@.-])/i.test(env) ? "es" : "en"
}
