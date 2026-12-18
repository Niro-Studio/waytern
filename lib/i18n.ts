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

/** A real public X post, quoted verbatim and linked to its source. Metrics are the ones shown on X. */
type Post = { name: string; handle: string; initials: string; url: string; body: string; replies?: string; reposts?: string; quotes?: string; likes?: string; views?: string };
/** Copy for the three beats of the pinned tern hero. */
export type HeroStory = {
  scrollHint: string;
  sceneLabel: string;
  problem: { eyebrow: string; title: string; sub: string; missing: string; posts: Post[] };
  solution: { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; cta: string };
};

export type Dict = {
  meta: { title: string; description: string };
  nav: { how: string; campaigns: string; faq: string; cta: string; menu: string; wallet: string; account: string; main: string; lang: string };
  hero: { words: string[]; sub: string; start: string; explore: string; story: HeroStory };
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
      words: ["Sponsor", "real", "people,", "trips,", "and", "projects."],
      sub: "Pick a spot, get your brand featured, and release funds only when proof is shown.",
      start: "Start a campaign",
      explore: "Explore campaigns",
      story: {
        scrollHint: "Scroll to fly",
        sceneLabel: "A Waytern tern flying through the clouds",
        problem: {
          eyebrow: "[ The problem ]",
          title: "Asking for support is easy. Trusting it is hard.",
          sub: "Every week, people post a goal and a payment link. Sponsors cannot see proof, and creators have no safe place to hold the money.",
          missing: "No proof. No safe place for the funds.",
          posts: [
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
            { name: "xxByte", handle: "@xxByte", initials: "xB", url: "https://x.com/xxByte/status/2098368974538903867", body: "Started as a joke but sold quickly: Offering 6 places to sponsor your logo on my hacking hoodie. I will be in the biggest cyber security events during the cyber week in #Netherlands including One Conference and Hack The Hague.", quotes: "1", likes: "4", views: "352" },
            { name: "Zetet", handle: "@Zetetzone", initials: "Z", url: "https://x.com/Zetetzone/status/2116530642477281335", body: "my UK visa officially got rejected. no Breakpoint for me this year. huge thanks to @accretion_xyz for offering to sponsor my trip, @SolanaFndn for the creator pass, @SuperteamDE for the Breakpoint ticket.", replies: "88", reposts: "2", likes: "183", views: "15.9K" },
          ],
        },
        solution: {
          eyebrow: "[ The solution ]",
          title: "One place to sponsor, hold, and verify.",
          sub: "Waytern turns a hopeful post into a campaign with clear spots, fair prices, and money that moves only when proof is shown.",
          items: [
            { title: "3D sponsor spots", body: "Pick a spot on a laptop, a suitcase, a jacket, or a banner and see your logo there before you pay." },
            { title: "Local currency budgeting", body: "Plan in EUR, BRL, MXN, GBP, or CAD. Reflector FX converts it live to USDC." },
            { title: "Milestone escrow on Stellar", body: "Trustless Work holds the USDC and releases it only when you approve the proof." },
          ],
          cta: "Explore campaigns",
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
      fine: "Cards marked Example are illustrations, not live campaigns. Amounts are test USDC.",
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
      trust: "Trust", escrowTestnet: "Escrow and testnet", docs: "Documentation", analytics: "Analytics", explorer: "Stellar Expert",
      project: "Project", github: "GitHub",
      built: "Built on Stellar",
      testnet: "Stellar testnet · test USDC only, no real money moves yet",
      mainnet: "Stellar mainnet · real USDC · this software is not audited",
      noSponsoring: "Sponsoring isn't open on this preview yet. The testnet escrow isn't connected.",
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
      words: ["Patrocina", "personas,", "viajes", "y", "proyectos", "reales."],
      sub: "Elige un espacio, pon tu marca y libera el apoyo solo cuando se compruebe la meta.",
      start: "Crear una campaña",
      explore: "Explorar campañas",
      story: {
        scrollHint: "Desliza para volar",
        sceneLabel: "Un charrán de Waytern volando entre las nubes",
        problem: {
          eyebrow: "[ El problema ]",
          title: "Pedir apoyo es fácil. Confiar es difícil.",
          sub: "Cada semana alguien publica una meta y un enlace de pago. Quien patrocina no puede ver pruebas, y quien crea no tiene un lugar seguro donde guardar el dinero.",
          missing: "Sin pruebas. Sin un lugar seguro para los fondos.",
          posts: [
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
            { name: "xxByte", handle: "@xxByte", initials: "xB", url: "https://x.com/xxByte/status/2098368974538903867", body: "Started as a joke but sold quickly: Offering 6 places to sponsor your logo on my hacking hoodie. I will be in the biggest cyber security events during the cyber week in #Netherlands including One Conference and Hack The Hague.", quotes: "1", likes: "4", views: "352" },
            { name: "Zetet", handle: "@Zetetzone", initials: "Z", url: "https://x.com/Zetetzone/status/2116530642477281335", body: "my UK visa officially got rejected. no Breakpoint for me this year. huge thanks to @accretion_xyz for offering to sponsor my trip, @SolanaFndn for the creator pass, @SuperteamDE for the Breakpoint ticket.", replies: "88", reposts: "2", likes: "183", views: "15.9K" },
          ],
        },
        solution: {
          eyebrow: "[ La solución ]",
          title: "Un lugar para patrocinar, guardar y verificar.",
          sub: "Waytern convierte una publicación con buenas intenciones en una campaña con espacios claros, precios justos y dinero que solo se mueve cuando hay pruebas.",
          items: [
            { title: "Espacios 3D para patrocinar", body: "Elige un espacio en una laptop, una maleta, una chaqueta o un banner y ve tu logo ahí antes de pagar." },
            { title: "Presupuesto en moneda local", body: "Planifica en EUR, BRL, MXN, GBP o CAD. Reflector FX lo convierte en vivo a USDC." },
            { title: "Escrow por hitos en Stellar", body: "Trustless Work guarda el USDC y lo libera solo cuando apruebas la prueba." },
          ],
          cta: "Explorar campañas",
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
      fine: "Las tarjetas marcadas como Ejemplo son ilustraciones, no campañas reales. Los montos son USDC de prueba.",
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
      trust: "Confianza", escrowTestnet: "Escrow y testnet", docs: "Documentación", analytics: "Analíticas", explorer: "Stellar Expert",
      project: "Proyecto", github: "GitHub",
      built: "Construido sobre Stellar",
      testnet: "Stellar testnet · solo USDC de prueba, todavía no se mueve dinero real",
      mainnet: "Stellar mainnet · USDC real · este software no está auditado",
      noSponsoring: "El patrocinio todavía no está abierto en esta vista previa. El escrow de testnet no está conectado.",
    },
    examples: {
      "example-individual-hackathon": { title: "Viaje a un hackathon en Lisboa", owner: "Persona de ejemplo", place: "Lisboa, Portugal", milestones: ["Vuelo", "Alojamiento", "Entrada"], closes: "28 feb" },
      "example-individual-course": { title: "Terminar un curso de seguridad de smart contracts", owner: "Estudiante de ejemplo", place: "En línea", milestones: ["Inscripción", "Costo del examen"], closes: "15 mar" },
      "example-community-lab": { title: "Laboratorio de hardware abierto para un club juvenil de programación", owner: "Grupo comunitario de ejemplo", place: "Nairobi, Kenia", milestones: ["Equipos comprados", "Primer taller realizado", "Informe público"], closes: "10 abr" },
      "example-community-garden": { title: "Tanques de agua de lluvia para una huerta escolar", owner: "Asociación vecinal de ejemplo", place: "Medellín, Colombia", milestones: ["Tanques instalados", "Huerta plantada", "Informe con fotos"], closes: "2 may" },
    },
  },
};
