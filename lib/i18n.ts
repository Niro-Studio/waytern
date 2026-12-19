import type { CampaignType, Category } from "@/lib/categories";

/** Minimal EN/ES dictionary for the landing, header and footer. No library needed. */
export type Lang = "en" | "es";
export const LANGS: Lang[] = ["en", "es"];
export const LANG_COOKIE = "wt_lang";

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "es";
}

/** Picks a language from an Accept-Language header. Spanish wins only if it ranks first among en/es. */
export function langFromAcceptLanguage(header: string | null | undefined): Lang {
  if (!header) return "en";
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
}

export const LOCALE: Record<Lang, string> = { en: "en-US", es: "es-ES" };

type Card = { label: string; title: string; body: string };
type ExampleText = { title: string; owner: string; place: string; milestones: string[]; closes: string };

/** A real public post, quoted verbatim and linked to its source. Metrics are the ones shown on X. */
type Post = { name: string; handle: string; initials: string; url: string; body: string; replies?: string; reposts?: string; quotes?: string; likes?: string; views?: string };
/** Copy for the three beats of the pinned tern hero. The sections below carry the full explanation. */
export type HeroStory = {
  scrollHint: string;
  sceneLabel: string;
  problem: { eyebrow: string; title: string; sub: string; missing: string; more: string; posts: Post[] };
  solution: { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; cta: string };
};

export type Dict = {
  meta: { title: string; description: string };
  nav: { how: string; campaigns: string; faq: string; cta: string; menu: string; wallet: string; account: string; main: string; lang: string };
  hero: {
    words: string[];
    sub: string;
    band: string;
    start: string;
    explore: string;
    story: HeroStory;
    trust: { powered: string; soon: string; live: string[]; next: { name: string; note: string }[] };
  };
  cases: { eyebrow: string; titleA: string; titleB: string; titleC: string; sub: string; items: Card[]; individual: { who: string; chips: string[]; progress: string }; community: { who: string; stages: string[] }; sponsorsLead: string; sponsorsRest: string; fundAll: string };
  how: { eyebrow: string; titleA: string; titleB: string; sub: string; steps: Card[] };
  featured: { viewAll: string; eyebrow: string; titleA: string; titleB: string; sub: string; all: string; individual: string; community: string; filterLabel: string; example: string; closes: string; of: string; funded: string; milestones: string; fine: string; dbError: string };
  faq: { eyebrow: string; titleA: string; titleB: string; items: { q: string; a: string }[] };
  common: { types: Record<CampaignType, string>; categories: Record<Category, string> };
  escrow: { eyebrow: string; title: string; a: { t: string; p: string; link: string }; b: { t: string; p: string }; c: { t: string; p: string } };
  footer: { about: string; product: string; browse: string; start: string; how: string; trust: string; escrowTestnet: string; docs: string; analytics: string; explorer: string; project: string; github: string; built: string; testnet: string; mainnet: string; noSponsoring: string };
  examples: Record<string, ExampleText>;
};

export const DICT: Record<Lang, Dict> = {
  en: {
    meta: {
      title: "Waytern · Sponsor real people, trips, and projects.",
      description: "Sponsor real people, trips, and projects. Pick a spot, get your brand featured, and release funds only when proof is shown.",
    },
    nav: { how: "How it works", campaigns: "Campaigns", faq: "FAQ", cta: "Start a campaign", menu: "Menu", wallet: "Connect wallet", account: "Account", main: "Main", lang: "Language" },
    hero: {
      words: ["Propose", "your", "journey.", "Or", "back", "one."],
      sub: "The one place both sides already come to.",
      band: "Back a journey you believe in.",
      start: "Start a campaign",
      explore: "Explore campaigns",
      trust: {
        powered: "Powered by",
        soon: "Coming soon",
        live: ["Stellar", "Soroban", "Trustless Work", "Reflector", "Circle USDC"],
        next: [
          { name: "Fiat on-ramps and off-ramps", note: "Card or bank to USDC and local currency" },
          { name: "Stellar Anchors", note: "MoneyGram Access" },
          { name: "Passkey smart wallets", note: "Sign in without a seed phrase" },
        ],
      },
      story: {
        scrollHint: "Scroll to fly",
        sceneLabel: "A Waytern tern flying through the clouds",
        problem: {
          eyebrow: "[ Real cases ]",
          title: "Real people, real destinations.",
          sub: "Publish a path. Someone backs the step they believe in.",
          missing: "",
          more: "See more cases",
          posts: [
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
            { name: "xxByte", handle: "@xxByte", initials: "xB", url: "https://x.com/xxByte/status/2098368974538903867", body: "Started as a joke but sold quickly: Offering 6 places to sponsor your logo on my hacking hoodie. I will be in the biggest cyber security events during the cyber week in #Netherlands including One Conference and Hack The Hague.", quotes: "1", likes: "4", views: "352" },
          ],
        },
        solution: {
          eyebrow: "[ The hub ]",
          title: "Publish here. Get found here.",
          sub: "A post reaches a handful. This is the hub.",
          items: [
            { title: "Propose your journey", body: "One campaign is enough." },
            { title: "Help because you believe", body: "A brand or a person can back you." },
            { title: "Give a spot back", body: "Recognition on the journey." },
          ],
          cta: "Start a campaign",
        },
      },
    },
    cases: {
      eyebrow: "[ Two ways to use it ]",
      titleA: "One simple way to back ",
      titleB: "two kinds",
      titleC: " of campaign.",
      sub: "Fund a person with a concrete goal or a community with a plan. Every milestone is paid only when it is met.",
      items: [
        { label: "01 · Individual campaigns", title: "A person funds a concrete goal.", body: "Each cost is its own milestone with a fixed amount." },
        { label: "02 · Community impact projects", title: "A group funds a project with checkpoints.", body: "Sponsors see what each contribution unlocks." },
      ],
      individual: { who: "Builder", chips: ["Flight", "Lodging", "Ticket"], progress: "$100 of $450 funded" },
      community: { who: "Community", stages: ["Equipment", "First workshop", "Public report"] },
      sponsorsLead: "Sponsors",
      sponsorsRest: " can fund one milestone, or the whole campaign at once.",
      fundAll: "Full campaign",
    },
    how: {
      eyebrow: "[ How it works ]",
      titleA: "Four steps from goal to ",
      titleB: "proof.",
      sub: "Nobody in the middle holds the money. It stays protected until you approve the proof.",
      steps: [
        { label: "01", title: "Create campaign", body: "Name the goal and split it into milestones with a fixed USDC amount." },
        { label: "02", title: "Sponsor a milestone", body: "A sponsor picks a milestone and signs the funding in their own wallet." },
        { label: "03", title: "Funds stay protected", body: "The USDC is locked in a contract on Stellar. Waytern never holds it." },
        { label: "04", title: "Released on proof", body: "When you approve the proof, the funds are released." },
      ],
    },
    featured: {
      viewAll: "View all",
      eyebrow: "[ Featured campaigns ]",
      titleA: "Find something worth ",
      titleB: "backing.",
      sub: "Filter by type and fund the milestone you care about.",
      all: "All",
      individual: "Individual",
      community: "Community",
      filterLabel: "Filter campaigns",
      example: "Example",
      closes: "Closes",
      of: "of",
      funded: "funded",
      milestones: "Milestones",
      fine: "Cards marked Example are illustrations, not live campaigns. Amounts are in USDC.",
      dbError: "Live campaigns are not available right now. Examples are shown below.",
    },
    faq: {
      eyebrow: "[ FAQ ]",
      titleA: "Straight ",
      titleB: "answers.",
      items: [
        { q: "Who holds the funds?", a: "A contract on Stellar holds the USDC for each milestone. Waytern cannot move it." },
        { q: "What counts as proof?", a: "Each milestone states its own condition, for example a booking, a ticket, an event acceptance or a public report. Share a public link and never a private document." },
        { q: "What happens if a milestone is never met?", a: "Funds stay locked in the Stellar escrow and never release without sponsor approval. If a milestone is not delivered or there is a disagreement, either side can open an on-chain dispute so the dispute resolver can return the USDC to the sponsor." },
        { q: "Can I fund a full campaign at once?", a: "Yes. A sponsor can fund one milestone, or choose Full campaign while no milestone has a sponsor. One escrow holds every milestone and each one is released separately, only when you approve its proof." },
        { q: "What do I need to sponsor a campaign?", a: "Connect a Stellar wallet such as Freighter with USDC, pick a spot or fund the full campaign, and sign the deposit directly into the Trustless Work escrow contract. You can also budget in EUR, BRL, MXN, GBP, or CAD with live Reflector FX rates." },
      ],
    },
    common: {
      types: { individual: "Individual", community: "Community" },
      categories: {
        travel_to_event: "Travel to event",
        education: "Education",
        equipment: "Equipment",
        founder_project: "Founder project",
        impact_project: "Impact project",
        community_organization: "Community organization",
        education_program: "Education program",
        environment: "Environment",
        other_individual: "Other",
        other_community: "Other",
      },
    },
    escrow: {
      eyebrow: "[ Why escrow ]",
      title: "Rules you can check yourself.",
      a: { t: "On-chain transparency", p: "Every funding and release is a Stellar transaction. Each one links to its hash on Stellar Expert.", link: "Open Stellar Expert" },
      b: { t: "Release by milestone", p: "USDC for a milestone moves only when its condition is met and the sponsor approves the proof." },
      c: { t: "Not held by Waytern", p: "The contract holds the funds, not us. Sponsors and builders sign in their own wallets." },
    },
    footer: {
      about: "Sponsor real people and projects. Funds stay protected until the proof is approved.",
      product: "Product", browse: "Browse campaigns", start: "Start a campaign", how: "How it works",
      trust: "Trust", escrowTestnet: "Escrow", docs: "Documentation", analytics: "Analytics", explorer: "Stellar Expert",
      project: "Project", github: "GitHub",
      built: "Built on Stellar",
      testnet: "Stellar · USDC escrow, early access",
      mainnet: "Stellar mainnet · real USDC · this software is not audited",
      noSponsoring: "Sponsoring isn't open on this preview yet.",
    },
    examples: {},
  },
  es: {
    meta: {
      title: "Waytern · Patrocina personas, viajes y proyectos reales.",
      description: "Patrocina personas, viajes y proyectos reales. Elige un espacio, pon tu marca y libera el apoyo solo cuando se compruebe la meta.",
    },
    nav: { how: "Cómo funciona", campaigns: "Campañas", faq: "Preguntas", cta: "Crear campaña", menu: "Menú", wallet: "Conectar wallet", account: "Cuenta", main: "Principal", lang: "Idioma" },
    hero: {
      words: ["Propón", "tu", "viaje.", "O", "apoya", "uno."],
      sub: "El punto céntrico al que ya llegan los dos lados.",
      band: "Apoya un viaje en el que crees.",
      start: "Crear una campaña",
      explore: "Explorar campañas",
      trust: {
        powered: "Impulsado por",
        soon: "Próximamente",
        live: ["Stellar", "Soroban", "Trustless Work", "Reflector", "Circle USDC"],
        next: [
          { name: "Rampas fiat de entrada y salida", note: "Tarjeta o banco hacia USDC y moneda local" },
          { name: "Anclas de Stellar", note: "MoneyGram Access" },
          { name: "Wallets con passkey", note: "Entrar sin una frase semilla" },
        ],
      },
      story: {
        scrollHint: "Desliza para volar",
        sceneLabel: "Un charrán de Waytern volando entre las nubes",
        problem: {
          eyebrow: "[ Casos reales ]",
          title: "Personas reales, destinos reales.",
          sub: "Publica un camino. Alguien apoya el paso en el que cree.",
          missing: "",
          more: "Ver más casos",
          posts: [
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
            { name: "xxByte", handle: "@xxByte", initials: "xB", url: "https://x.com/xxByte/status/2098368974538903867", body: "Started as a joke but sold quickly: Offering 6 places to sponsor your logo on my hacking hoodie. I will be in the biggest cyber security events during the cyber week in #Netherlands including One Conference and Hack The Hague.", quotes: "1", likes: "4", views: "352" },
          ],
        },
        solution: {
          eyebrow: "[ El punto ]",
          title: "Publica aquí. Te encuentran aquí.",
          sub: "Una publicación llega a unos pocos. Este es el punto.",
          items: [
            { title: "Propón tu viaje", body: "Una campaña basta." },
            { title: "Ayuda porque crees", body: "Una marca o una persona puede apoyarte." },
            { title: "Ofrece un lugar", body: "Reconocimiento en el camino." },
          ],
          cta: "Crear una campaña",
        },
      },
    },
    cases: {
      eyebrow: "[ Dos formas de usarlo ]",
      titleA: "Una forma simple de apoyar ",
      titleB: "dos tipos",
      titleC: " de campaña.",
      sub: "Financia a una persona con una meta concreta o a una comunidad con un plan. Cada hito se paga solo cuando se cumple.",
      items: [
        { label: "01 · Campañas individuales", title: "Una persona financia una meta concreta.", body: "Cada gasto es un hito con un monto fijo." },
        { label: "02 · Proyectos de impacto comunitario", title: "Un grupo financia un proyecto con etapas.", body: "Quienes patrocinan ven qué desbloquea cada aporte." },
      ],
      individual: { who: "Creador", chips: ["Vuelo", "Alojamiento", "Entrada"], progress: "$100 de $450 financiados" },
      community: { who: "Comunidad", stages: ["Equipos", "Primer taller", "Informe público"] },
      sponsorsLead: "Quienes patrocinan",
      sponsorsRest: " pueden financiar un hito o la campaña completa de una vez.",
      fundAll: "Toda la campaña",
    },
    how: {
      eyebrow: "[ Cómo funciona ]",
      titleA: "Cuatro pasos de la meta a la ",
      titleB: "prueba.",
      sub: "Nadie en el medio guarda el dinero. Queda protegido hasta que apruebes la prueba.",
      steps: [
        { label: "01", title: "Crea la campaña", body: "Define la meta y divídela en hitos con un monto fijo en USDC." },
        { label: "02", title: "Patrocina un hito", body: "Quien patrocina elige un hito y firma el aporte desde su propia wallet." },
        { label: "03", title: "Fondos protegidos", body: "El USDC queda bloqueado en un contrato en Stellar. Waytern nunca lo tiene." },
        { label: "04", title: "Liberado con la prueba", body: "Cuando apruebas la prueba, los fondos se liberan." },
      ],
    },
    featured: {
      viewAll: "Ver todas",
      eyebrow: "[ Campañas destacadas ]",
      titleA: "Encuentra algo que valga la pena ",
      titleB: "apoyar.",
      sub: "Filtra por tipo y financia el hito que te importa.",
      all: "Todas",
      individual: "Individuales",
      community: "Comunitarias",
      filterLabel: "Filtrar campañas",
      example: "Ejemplo",
      closes: "Cierra el",
      of: "de",
      funded: "financiados",
      milestones: "Hitos",
      fine: "Las tarjetas marcadas como Ejemplo son ilustraciones, no campañas reales. Los montos son en USDC.",
      dbError: "Las campañas en vivo no están disponibles ahora. Abajo se muestran ejemplos.",
    },
    faq: {
      eyebrow: "[ Preguntas ]",
      titleA: "Respuestas ",
      titleB: "directas.",
      items: [
        { q: "¿Quién guarda los fondos?", a: "Un contrato en Stellar guarda el USDC de cada hito. Waytern no puede moverlo." },
        { q: "¿Qué cuenta como prueba?", a: "Cada hito define su propia condición, por ejemplo una reserva, una entrada, la aceptación a un evento o un informe público. Comparte un enlace público y nunca un documento privado." },
        { q: "¿Qué pasa si un hito nunca se cumple?", a: "Los fondos quedan bloqueados en el escrow de Stellar y nunca se liberan sin aprobación del patrocinador. Si un hito no se cumple o hay un desacuerdo, cualquiera de las partes puede abrir una disputa on-chain para que el resolutor devuelva el USDC al patrocinador." },
        { q: "¿Puedo financiar una campaña completa de una vez?", a: "Sí. Quien patrocina puede financiar un hito, o elegir Toda la campaña mientras ningún hito tenga patrocinador. Un solo escrow guarda todos los hitos y cada uno se libera por separado, solo cuando apruebas su prueba." },
        { q: "¿Qué necesito para patrocinar una campaña?", a: "Conecta una wallet de Stellar como Freighter con USDC, elige un espacio o financia toda la campaña y firma el depósito directo en el contrato de escrow de Trustless Work. También puedes presupuestar en EUR, BRL, MXN, GBP o CAD con tasas en vivo de Reflector." },
      ],
    },
    common: {
      types: { individual: "Individual", community: "Comunitaria" },
      categories: {
        travel_to_event: "Viaje a un evento",
        education: "Educación",
        equipment: "Equipo",
        founder_project: "Proyecto emprendedor",
        impact_project: "Proyecto de impacto",
        community_organization: "Organización comunitaria",
        education_program: "Programa educativo",
        environment: "Medio ambiente",
        other_individual: "Otros",
        other_community: "Otros",
      },
    },
    escrow: {
      eyebrow: "[ Por qué escrow ]",
      title: "Reglas que puedes comprobar por tu cuenta.",
      a: { t: "Transparencia on-chain", p: "Cada aporte y cada liberación es una transacción de Stellar. Cada una enlaza a su hash en Stellar Expert.", link: "Abrir Stellar Expert" },
      b: { t: "Liberación por hito", p: "El USDC de un hito se mueve solo cuando se cumple su condición y quien patrocina aprueba la prueba." },
      c: { t: "Waytern no lo custodia", p: "El contrato guarda los fondos, no nosotros. Quienes patrocinan y quienes crean firman desde sus propias wallets." },
    },
    footer: {
      about: "Patrocina personas y proyectos reales. Tu apoyo queda protegido hasta que se aprueba la prueba.",
      product: "Producto", browse: "Ver campañas", start: "Crear una campaña", how: "Cómo funciona",
      trust: "Confianza", escrowTestnet: "Escrow", docs: "Documentación", analytics: "Analíticas", explorer: "Stellar Expert",
      project: "Proyecto", github: "GitHub",
      built: "Construido sobre Stellar",
      testnet: "Stellar · escrow en USDC, acceso anticipado",
      mainnet: "Stellar mainnet · USDC real · este software no está auditado",
      noSponsoring: "El patrocinio todavía no está abierto en esta vista previa.",
    },
    examples: {
      "example-individual-hackathon": { title: "Viaje a un hackathon en Lisboa", owner: "Persona de ejemplo", place: "Lisboa, Portugal", milestones: ["Vuelo", "Alojamiento", "Entrada"], closes: "28 feb" },
      "example-individual-course": { title: "Terminar un curso de seguridad de smart contracts", owner: "Estudiante de ejemplo", place: "En línea", milestones: ["Inscripción", "Costo del examen"], closes: "15 mar" },
      "example-community-lab": { title: "Laboratorio de hardware abierto para un club juvenil de programación", owner: "Grupo comunitario de ejemplo", place: "Nairobi, Kenia", milestones: ["Equipos comprados", "Primer taller realizado", "Informe público"], closes: "10 abr" },
      "example-community-garden": { title: "Tanques de agua de lluvia para una huerta escolar", owner: "Asociación vecinal de ejemplo", place: "Medellín, Colombia", milestones: ["Tanques instalados", "Huerta plantada", "Informe con fotos"], closes: "2 may" },
    },
  },
};
