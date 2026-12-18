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

type Post = { name: string; handle: string; initials: string; time: string; body: string; replies: string; reposts: string; likes: string };
export type Story = {
  scrollHint: string;
  sceneLabel: string;
  problem: { eyebrow: string; title: string; sub: string; verified: string; missing: string; posts: Post[] };
  solution: { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; stats: { value: number; label: string }[]; cta: string };
  roadmap: {
    eyebrow: string;
    titleA: string;
    titleB: string;
    sub: string;
    flowTitle: string;
    flow: Card[];
    roadTitle: string;
    road: { label: string; title: string; body: string; status: string; live: boolean }[];
  };
};

export type Dict = {
  meta: { title: string; description: string };
  nav: { how: string; campaigns: string; faq: string; cta: string; menu: string; wallet: string; account: string; main: string; lang: string };
  hero: { words: string[]; sub: string; start: string; explore: string };
  story: Story;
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
    },
    story: {
      scrollHint: "Scroll",
      sceneLabel: "A Waytern tern flying through the clouds",
      problem: {
        eyebrow: "[ The problem ]",
        title: "Asking for support is easy. Trusting it is hard.",
        sub: "Every week, people post a goal and a payment link. Sponsors have no way to see proof, and creators have no safe way to hold the money.",
        verified: "Waytern fixes this",
        missing: "No proof. No safe place for the funds.",
        posts: [
          { name: "Luna Ortiz", handle: "@luna.builds", initials: "LO", time: "2h", body: "Got accepted to a hackathon in Berlin! The flight is $640 and I am short. If anyone wants to sponsor it, send me a message. I will post photos after.", replies: "48", reposts: "112", likes: "1.2K" },
          { name: "Mateo Rivas", handle: "@mateo.makes", initials: "MR", time: "5h", body: "My short film got into a festival. I need a ticket and two nights. Would love a sponsor. Payment link is in my bio.", replies: "23", reposts: "61", likes: "894" },
          { name: "Nia Brooks", handle: "@nia.runs", initials: "NB", time: "1d", body: "Qualified for the regional trail championship. Entry and travel cost $900. Sponsors get my logo on my jersey. I promise I will share the receipts.", replies: "17", reposts: "34", likes: "570" },
          { name: "Sofia Duarte", handle: "@dev.sofia", initials: "SD", time: "2d", body: "A few people asked how they can be sure their money goes to the trip. Honestly, I do not have a good answer yet.", replies: "92", reposts: "205", likes: "2.4K" },
        ],
      },
      solution: {
        eyebrow: "[ The solution ]",
        title: "One place to sponsor, hold, and verify.",
        sub: "Waytern turns a hopeful post into a campaign with clear spots, fair prices, and money that moves only when proof is shown.",
        items: [
          { title: "3D sponsor spots", body: "Sponsors pick a spot on a laptop, a suitcase, a jacket, or a banner and see their logo there before they pay." },
          { title: "Local currency budgeting", body: "Plan in EUR, BRL, MXN, GBP, or CAD. Reflector FX converts it live to USDC on Stellar." },
          { title: "Milestone escrow", body: "Trustless Work holds the USDC in a Stellar escrow and releases it only when the sponsor approves the proof." },
        ],
        stats: [
          { value: 6, label: "3D surfaces" },
          { value: 5, label: "local currencies" },
          { value: 4, label: "steps to release" },
        ],
        cta: "Explore campaigns",
      },
      roadmap: {
        eyebrow: "[ How it works and what is next ]",
        titleA: "From first deploy to ",
        titleB: "multi-asset payouts.",
        sub: "Follow one sponsorship through the escrow, then see where Waytern is going.",
        flowTitle: "How a sponsorship works",
        flow: [
          { label: "01", title: "Deploy", body: "The campaign gets its own escrow contract on Stellar. Waytern never holds the funds." },
          { label: "02", title: "Fund USDC", body: "The sponsor signs the funding in their own wallet and the USDC is locked." },
          { label: "03", title: "Proof", body: "The creator shares proof of the trip, the event, or the milestone." },
          { label: "04", title: "Release", body: "The sponsor approves and the funds go straight to the creator." },
        ],
        roadTitle: "Roadmap",
        road: [
          { label: "Now", title: "Testnet live", body: "Real escrows, real proof, and 3D sponsor spots on Stellar Testnet.", status: "Live", live: true },
          { label: "Next", title: "Mainnet launch", body: "Real USDC on the Stellar public network after the security review.", status: "Planned", live: false },
          { label: "Soon", title: "Creator and Event tiers", body: "Profiles and plans for creators, event organizers, and teams.", status: "Planned", live: false },
          { label: "Later", title: "Multi-asset payouts", body: "Fund in one asset and pay out in the asset the creator prefers.", status: "Planned", live: false },
        ],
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
        { q: "What if a milestone is never met?", a: "This MVP does not refund automatically. The USDC stays in escrow until the sponsor signs a release." },
        { q: "Can I fund a whole campaign at once?", a: "Yes. A sponsor can fund one milestone, or choose Full campaign while no milestone has a sponsor. One escrow holds every milestone and each one is released separately, only when you approve its proof." },
        { q: "Why can't I sponsor on this preview?", a: "Sponsoring isn't open on this preview yet. The testnet escrow isn't connected." },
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
    },
    story: {
      scrollHint: "Desliza",
      sceneLabel: "Un charrán de Waytern volando entre las nubes",
      problem: {
        eyebrow: "[ El problema ]",
        title: "Pedir apoyo es fácil. Confiar es difícil.",
        sub: "Cada semana alguien publica una meta y un enlace de pago. Quien patrocina no puede ver pruebas, y quien crea no tiene un lugar seguro donde guardar el dinero.",
        verified: "Waytern lo resuelve",
        missing: "Sin pruebas. Sin un lugar seguro para los fondos.",
        posts: [
          { name: "Luna Ortiz", handle: "@luna.builds", initials: "LO", time: "2 h", body: "¡Me aceptaron en un hackathon en Berlín! El vuelo cuesta $640 y me falta. Si alguien quiere patrocinarlo, escríbeme. Subiré fotos después.", replies: "48", reposts: "112", likes: "1,2 K" },
          { name: "Mateo Rivas", handle: "@mateo.makes", initials: "MR", time: "5 h", body: "Mi cortometraje entró a un festival. Necesito el boleto y dos noches. Me encantaría tener un patrocinador. El enlace de pago está en mi perfil.", replies: "23", reposts: "61", likes: "894" },
          { name: "Nia Brooks", handle: "@nia.runs", initials: "NB", time: "1 d", body: "Clasifiqué al campeonato regional de trail. La inscripción y el viaje cuestan $900. Quien patrocine tendrá su logo en mi camiseta. Prometo compartir los recibos.", replies: "17", reposts: "34", likes: "570" },
          { name: "Sofia Duarte", handle: "@dev.sofia", initials: "SD", time: "2 d", body: "Varias personas me preguntaron cómo pueden estar seguras de que su dinero va al viaje. La verdad es que todavía no tengo una buena respuesta.", replies: "92", reposts: "205", likes: "2,4 K" },
        ],
      },
      solution: {
        eyebrow: "[ La solución ]",
        title: "Un lugar para patrocinar, guardar y verificar.",
        sub: "Waytern convierte una publicación con buenas intenciones en una campaña con espacios claros, precios justos y dinero que solo se mueve cuando hay pruebas.",
        items: [
          { title: "Espacios 3D para patrocinar", body: "Quien patrocina elige un espacio en una laptop, una maleta, una chaqueta o un banner y ve su logo ahí antes de pagar." },
          { title: "Presupuesto en moneda local", body: "Planifica en EUR, BRL, MXN, GBP o CAD. Reflector FX lo convierte en vivo a USDC en Stellar." },
          { title: "Escrow por hitos", body: "Trustless Work guarda el USDC en un escrow de Stellar y lo libera solo cuando quien patrocina aprueba la prueba." },
        ],
        stats: [
          { value: 6, label: "superficies 3D" },
          { value: 5, label: "monedas locales" },
          { value: 4, label: "pasos hasta liberar" },
        ],
        cta: "Explorar campañas",
      },
      roadmap: {
        eyebrow: "[ Cómo funciona y qué sigue ]",
        titleA: "Del primer despliegue a los ",
        titleB: "pagos multiactivo.",
        sub: "Sigue un patrocinio por el escrow y mira hacia dónde va Waytern.",
        flowTitle: "Cómo funciona un patrocinio",
        flow: [
          { label: "01", title: "Despliegue", body: "La campaña recibe su propio contrato de escrow en Stellar. Waytern nunca guarda los fondos." },
          { label: "02", title: "Fondear USDC", body: "Quien patrocina firma el aporte en su propia wallet y el USDC queda bloqueado." },
          { label: "03", title: "Prueba", body: "Quien crea comparte la prueba del viaje, del evento o del hito." },
          { label: "04", title: "Liberación", body: "Quien patrocina aprueba y los fondos van directo a quien creó la campaña." },
        ],
        roadTitle: "Hoja de ruta",
        road: [
          { label: "Ahora", title: "Testnet activa", body: "Escrows reales, pruebas reales y espacios 3D en Stellar Testnet.", status: "Activo", live: true },
          { label: "Sigue", title: "Lanzamiento en Mainnet", body: "USDC real en la red pública de Stellar después de la revisión de seguridad.", status: "Planeado", live: false },
          { label: "Pronto", title: "Planes para creadores y eventos", body: "Perfiles y planes para creadores, organizadores de eventos y equipos.", status: "Planeado", live: false },
          { label: "Después", title: "Pagos multiactivo", body: "Financia en un activo y paga en el que prefiera quien crea la campaña.", status: "Planeado", live: false },
        ],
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
        { q: "¿Qué pasa si un hito nunca se cumple?", a: "Este MVP no reembolsa automáticamente. El USDC se queda en escrow hasta que quien patrocina firme una liberación." },
        { q: "¿Puedo financiar una campaña completa de una vez?", a: "Sí. Quien patrocina puede financiar un hito, o elegir Toda la campaña mientras ningún hito tenga patrocinador. Un solo escrow guarda todos los hitos y cada uno se libera por separado, solo cuando apruebas su prueba." },
        { q: "¿Por qué no puedo patrocinar en esta vista previa?", a: "El patrocinio todavía no está abierto en esta vista previa. El escrow de testnet no está conectado." },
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
