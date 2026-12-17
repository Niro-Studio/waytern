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

export type Dict = {
  meta: { title: string; description: string };
  nav: { how: string; campaigns: string; faq: string; cta: string; menu: string; wallet: string; account: string; main: string; lang: string };
  hero: { words: string[]; sub: string; start: string; explore: string };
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
      title: "Waytern · Back the people and projects moving forward.",
      description: "A marketplace of campaigns with milestones funded in escrow on Stellar. Your USDC is held in escrow and released when a milestone is met.",
    },
    nav: { how: "How it works", campaigns: "Campaigns", faq: "FAQ", cta: "Start a campaign", menu: "Menu", wallet: "Connect wallet", account: "Account", main: "Main", lang: "Language" },
    hero: {
      words: ["Back", "the", "people", "and", "projects", "moving", "forward."],
      sub: "Waytern is a marketplace of campaigns with milestones funded in escrow. Your USDC is held on Stellar and released when a milestone is met.",
      start: "Start a campaign",
      explore: "Explore campaigns",
    },
    cases: {
      eyebrow: "[ Two ways to use it ]",
      titleA: "One escrow, ",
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
      fundAll: "Fund entire campaign",
    },
    how: {
      eyebrow: "[ How it works ]",
      titleA: "Four steps from goal to ",
      titleB: "proof.",
      sub: "No middleman holds the money. The contract does, and it follows the rules set up front.",
      steps: [
        { label: "01", title: "Create campaign", body: "Name the goal and split it into milestones with a fixed USDC amount." },
        { label: "02", title: "Sponsor a milestone", body: "A sponsor picks a milestone and signs the funding in their own wallet." },
        { label: "03", title: "Funds held in escrow", body: "The USDC sits in an escrow contract on Stellar. Waytern never holds it." },
        { label: "04", title: "Released on proof", body: "When the sponsor approves the proof, the escrow releases the USDC." },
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
        { q: "Who holds the funds?", a: "A single-release escrow contract on Stellar holds the USDC for each milestone. Waytern cannot move it." },
        { q: "What counts as proof?", a: "Each milestone states its own condition, for example a booking, a ticket, an event acceptance or a public report. Share a public link and never a private document." },
        { q: "What if a milestone is never met?", a: "This MVP does not refund automatically. The USDC stays in escrow until the sponsor signs a release." },
        { q: "Can I fund a whole campaign at once?", a: "Yes. A sponsor can fund one milestone, or choose Fund entire campaign while no milestone has a sponsor. One escrow holds every milestone and each one is released separately, only when you approve its proof." },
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
      about: "Campaigns with milestones funded in escrow. USDC waits on Stellar and is released when a milestone is met.",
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
      title: "Waytern · Apoya a las personas y proyectos que siguen avanzando.",
      description: "Un marketplace de campañas con hitos financiados en escrow sobre Stellar. Tu USDC queda en escrow y se libera cuando se cumple un hito.",
    },
    nav: { how: "Cómo funciona", campaigns: "Campañas", faq: "Preguntas", cta: "Crear campaña", menu: "Menú", wallet: "Conectar wallet", account: "Cuenta", main: "Principal", lang: "Idioma" },
    hero: {
      words: ["Apoya", "a", "las", "personas", "y", "proyectos", "que", "siguen", "avanzando."],
      sub: "Waytern es un marketplace de campañas con hitos financiados en escrow. Tu USDC queda en Stellar y se libera cuando se cumple un hito.",
      start: "Crear una campaña",
      explore: "Explorar campañas",
    },
    cases: {
      eyebrow: "[ Dos formas de usarlo ]",
      titleA: "Un escrow, ",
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
      fundAll: "Financiar toda la campaña",
    },
    how: {
      eyebrow: "[ Cómo funciona ]",
      titleA: "Cuatro pasos de la meta a la ",
      titleB: "prueba.",
      sub: "Ningún intermediario guarda el dinero. Lo guarda el contrato, que sigue las reglas definidas desde el principio.",
      steps: [
        { label: "01", title: "Crea la campaña", body: "Define la meta y divídela en hitos con un monto fijo en USDC." },
        { label: "02", title: "Patrocina un hito", body: "Quien patrocina elige un hito y firma el aporte desde su propia wallet." },
        { label: "03", title: "Fondos en escrow", body: "El USDC queda en un contrato de escrow en Stellar. Waytern nunca lo tiene." },
        { label: "04", title: "Liberado con la prueba", body: "Cuando quien patrocina aprueba la prueba, el escrow libera el USDC." },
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
        { q: "¿Quién guarda los fondos?", a: "Un contrato de escrow de liberación única en Stellar guarda el USDC de cada hito. Waytern no puede moverlo." },
        { q: "¿Qué cuenta como prueba?", a: "Cada hito define su propia condición, por ejemplo una reserva, una entrada, la aceptación a un evento o un informe público. Comparte un enlace público y nunca un documento privado." },
        { q: "¿Qué pasa si un hito nunca se cumple?", a: "Este MVP no reembolsa automáticamente. El USDC se queda en escrow hasta que quien patrocina firme una liberación." },
        { q: "¿Puedo financiar una campaña completa de una vez?", a: "Sí. Quien patrocina puede financiar un hito, o elegir Financiar toda la campaña mientras ningún hito tenga patrocinador. Un solo escrow guarda todos los hitos y cada uno se libera por separado, solo cuando apruebas su prueba." },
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
      about: "Campañas con hitos financiados en escrow. El USDC espera en Stellar y se libera cuando se cumple un hito.",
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
