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
export type CaseGroup = "suitcase" | "laptop" | "apparel" | "travel";
type CatalogCase = { handle: string; url: string; group: CaseGroup; place: string; body: string; stat: string };
/** Copy for the three beats of the pinned tern hero. The sections below carry the full explanation. */
export type HeroStory = {
  scrollHint: string;
  sceneLabel: string;
  problem: { eyebrow: string; title: string; sub: string; missing: string; more: string; posts: Post[] };
  solution: { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; cta: string };
};

export type Dict = {
  meta: { title: string; description: string };
  nav: { how: string; campaigns: string; proof: string; faq: string; cta: string; menu: string; wallet: string; account: string; main: string; lang: string };
  hero: {
    words: string[];
    sub: string;
    band: string;
    start: string;
    explore: string;
    story: HeroStory;
    trust: { powered: string; soon: string; live: string[]; next: { name: string; note: string }[] };
    catalog: {
      title: string;
      close: string;
      all: string;
      view: string;
      explore: string;
      filters: string;
      groups: Record<CaseGroup, string>;
      items: CatalogCase[];
    };
  };
  cases: { eyebrow: string; titleA: string; titleB: string; titleC: string; sub: string; items: Card[]; individual: { who: string; chips: string[]; progress: string }; community: { who: string; stages: string[] }; sponsorsLead: string; sponsorsRest: string; fundAll: string };
  how: { eyebrow: string; titleA: string; titleB: string; sub: string; steps: Card[] };
  featured: { viewAll: string; eyebrow: string; titleA: string; titleB: string; sub: string; all: string; individual: string; community: string; filterLabel: string; example: string; closes: string; of: string; funded: string; milestones: string; fine: string; dbError: string };
  faq: { eyebrow: string; titleA: string; titleB: string; items: { q: string; a: string }[] };
  common: { types: Record<CampaignType, string>; categories: Record<Category, string> };
  escrow: { eyebrow: string; title: string; proofLink: string; a: { t: string; p: string; link: string }; b: { t: string; p: string }; c: { t: string; p: string } };
  footer: { about: string; product: string; browse: string; start: string; how: string; trust: string; escrowTestnet: string; proof: string; docs: string; analytics: string; explorer: string; project: string; github: string; built: string; testnet: string; mainnet: string; noSponsoring: string };
  examples: Record<string, ExampleText>;
};

export const DICT: Record<Lang, Dict> = {
  en: {
    meta: {
      title: "Waytern · Sponsor real people, trips, and projects.",
      description: "Sponsor real people, trips, and projects. Pick a spot, get your brand featured, and release funds only when proof is shown.",
    },
    nav: { how: "How it works", campaigns: "Campaigns", proof: "Mainnet Proof", faq: "FAQ", cta: "Start a campaign", menu: "Menu", wallet: "Connect wallet", account: "Account", main: "Main", lang: "Language" },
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
      catalog: {
        title: "Real cases",
        close: "Close",
        all: "All",
        view: "View on X",
        explore: "Explore live campaigns",
        filters: "Filter real cases",
        groups: { suitcase: "Suitcases", laptop: "Laptops", apparel: "Apparel", travel: "Travel" },
        items: [
          { handle: "@Cbiux_04", url: "https://x.com/Cbiux_04/status/2097382017813848559", group: "suitcase", place: "Costa Rica", body: "I'm selling ad space on my suitcase to help fund my trip. @spacexai Compile Amsterdam, Europe, Lisbon #Meridian with @StellarOrg @BuildOnStellar, and @EFDevcon India. 22 sponsor positions, spots start at $45.", stat: "1.5K views, 25 likes" },
          { handle: "@coinempress", url: "https://x.com/coinempress/status/2096943568208146499", group: "suitcase", place: "Singapore", body: "18 suitcase spots from $125 USDC for TOKEN2049 Singapore.", stat: "54K views, raised $3,000" },
          { handle: "@priyansh0327", url: "https://x.com/priyansh0327/status/2099796673522483585", group: "suitcase", place: "India", body: "Auctioned 14 suitcase spots for a 10-country tour: Dubai, Singapore, Tokyo, Berlin, Lisbon, London.", stat: "Bidding from $150" },
          { handle: "@nimsaraonline", url: "https://x.com/nimsaraonline/status/2100955502406512791", group: "suitcase", place: "Mumbai", body: "18 spots on a 3D suitcase from $75 USDC for Devcon Mumbai.", stat: "From $75 USDC" },
          { handle: "@Mr_TuanHoang", url: "https://x.com/Mr_TuanHoang/status/2104538631134151001", group: "suitcase", place: "Japan", body: "8 suitcase spots for a 14-day trip to Japan.", stat: "8 spots" },
          { handle: "@xgfa16", url: "https://x.com/xgfa16/status/2099334153141657824", group: "suitcase", place: "Indonesia", body: "Sold spots on clothes and a suitcase, a walking billboard, for Web3Week Asia in Jakarta.", stat: "Jakarta" },
          { handle: "@jurree", url: "https://x.com/jurree/status/2100199822640783763", group: "suitcase", place: "", body: "21 stickers in a 14-day auction to travel while building apps.", stat: "22K views" },
          { handle: "@VynseDev", url: "https://x.com/VynseDev/status/2092544016315306400", group: "laptop", place: "France", body: "10 MacBook stickers. Brands paid creators more than $20,000 through BrandMyLaptop.", stat: "10.4M views, 8K likes" },
          { handle: "@Mike_demo", url: "https://x.com/Mike_demo/status/2124881345729962252", group: "laptop", place: "USA", body: "Sold 4 of 7 laptop spots for AWS re:Invent, CloudFest, and WordCamps.", stat: "Raised $4,595 of $8,090" },
          { handle: "@arthur_gamby", url: "https://x.com/arthur_gamby/status/2112266783394496671", group: "laptop", place: "France", body: "11 MacBook spots starting at 295 EUR.", stat: "From 295 EUR" },
          { handle: "@chandanmettu", url: "https://x.com/chandanmettu/status/2093576380730765312", group: "laptop", place: "India", body: "Spots on a MacBook lid, an iPhone, and a backpack. The first $100 spot sold.", stat: "First spot sold" },
          { handle: "@creativelyange", url: "https://x.com/creativelyange/status/2101751258780758110", group: "laptop", place: "Canada / USA", body: "Built a custom site to sell a MacBook sticker grid.", stat: "MacBook grid" },
          { handle: "@ThomasJeu39", url: "https://x.com/ThomasJeu39/status/2092853336513114126", group: "laptop", place: "New Zealand", body: "Selling spots on a MacBook and a backpack.", stat: "MacBook and backpack" },
          { handle: "@xxByte", url: "https://x.com/xxByte/status/2098368974538903867", group: "apparel", place: "Netherlands", body: "Sold 6 logo spots on a hacking hoodie for One Conference and Hack The Hague.", stat: "6 spots sold" },
          { handle: "@divvsaxena", url: "https://x.com/divvsaxena/status/2099511443439976765", group: "apparel", place: "", body: "14 clothing spots for 30 days across tech videos and events. 5 startups paid $534.", stat: "2.6M views" },
          { handle: "@apurvajain24", url: "https://x.com/apurvajain24/status/2110000102966235632", group: "apparel", place: "", body: "13 outfit spots from $450 for Devcon.", stat: "46.4K views" },
          { handle: "@meowmeowwwxD", url: "https://x.com/meowmeowwwxD/status/2099854693338153207", group: "apparel", place: "Malaysia", body: "25 spots on a tote bag and a jacket for TOKEN2049 Singapore.", stat: "14.8K views" },
          { handle: "@soham_nayak04", url: "https://x.com/soham_nayak04/status/2093028359064436902", group: "apparel", place: "India", body: "8 logo and QR spots on a t-shirt from $50 for meetups and coworking spaces.", stat: "8.1K views" },
          { handle: "@rahulmalik_ai", url: "https://x.com/rahulmalik_ai/status/2098332144703807977", group: "apparel", place: "", body: "10 spots on the back of a shirt, from $29 to $999, to fund a 6-city trip.", stat: "$29 to $999" },
          { handle: "@shriyash_soni", url: "https://x.com/shriyash_soni/status/2099542804947251261", group: "apparel", place: "India", body: "Selling jacket logos for ETHGlobal Tokyo and KBW Korea.", stat: "Tokyo and Korea" },
          { handle: "@RVAClassic", url: "https://x.com/RVAClassic/status/2118597407533617384", group: "travel", place: "Vietnam", body: "Won 20 hackathons. Sponsorship tiers of $1,500 to $2,000 to fly to Solana Breakpoint London.", stat: "11.7K views" },
          { handle: "@Nadirrr", url: "https://x.com/Nadirrr/status/2099561920298934550", group: "travel", place: "Saudi Arabia", body: "Auctioned one brand per day at TOKEN2049 Singapore.", stat: "18.3K views" },
          { handle: "@Zetetzone", url: "https://x.com/Zetetzone/status/2116530642477281335", group: "travel", place: "Armenia", body: "Got sponsored to attend Breakpoint London, then the UK visa was rejected. A clear reason milestone funding protects both sides.", stat: "15.8K views" },
          { handle: "@jessyfries", url: "https://x.com/jessyfries/status/1847213097259270271", group: "travel", place: "", body: "Asked for $900 for a Devcon flight on X and received $500 the next day.", stat: "$500 the next day" },
          { handle: "@OhJay_001", url: "https://x.com/OhJay_001/status/1988747061206880359", group: "travel", place: "", body: "Seeking travel sponsorship for Devcon Argentina in exchange for content.", stat: "41K views" },
          { handle: "@iyanda2234", url: "https://x.com/iyanda2234/status/2102002113635069957", group: "travel", place: "Kenya", body: "GopherCon Africa reviewer seeking sponsorship to travel to Kenya.", stat: "GopherCon Africa" },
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
          more: "See all cases",
          posts: [
            { name: "Sebastián Ceciliano", handle: "@Cbiux_04", initials: "SC", url: "https://x.com/Cbiux_04/status/2097382017813848559", body: "I'm selling ad space on my suitcase to help fund my trip. @spacexai Compile Amsterdam, Europe, Lisbon #Meridian with @StellarOrg @BuildOnStellar, and @EFDevcon India. 22 sponsor positions, spots start at $45.", replies: "5", reposts: "2", likes: "25", views: "1.5K" },
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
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
      proofLink: "See the Mainnet Proof",
      a: { t: "On-chain transparency", p: "Every funding and release is a Stellar transaction. Each one links to its hash on Stellar Expert.", link: "Open Stellar Expert" },
      b: { t: "Release by milestone", p: "USDC for a milestone moves only when its condition is met and the sponsor approves the proof." },
      c: { t: "Not held by Waytern", p: "The contract holds the funds, not us. Sponsors and builders sign in their own wallets." },
    },
    footer: {
      about: "Sponsor real people and projects. Funds stay protected until the proof is approved.",
      product: "Product", browse: "Browse campaigns", start: "Start a campaign", how: "How it works",
      trust: "Trust", escrowTestnet: "Escrow", proof: "Mainnet Proof", docs: "Documentation", analytics: "Analytics", explorer: "Stellar Expert",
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
    nav: { how: "Cómo funciona", campaigns: "Campañas", proof: "Prueba Mainnet", faq: "Preguntas", cta: "Crear campaña", menu: "Menú", wallet: "Conectar wallet", account: "Cuenta", main: "Principal", lang: "Idioma" },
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
      catalog: {
        title: "Casos reales",
        close: "Cerrar",
        all: "Todos",
        view: "Ver en X",
        explore: "Explorar campañas en Waytern",
        filters: "Filtrar casos reales",
        groups: { suitcase: "Maletas", laptop: "Laptops", apparel: "Ropa", travel: "Viajes" },
        items: [
          { handle: "@Cbiux_04", url: "https://x.com/Cbiux_04/status/2097382017813848559", group: "suitcase", place: "Costa Rica", body: "I'm selling ad space on my suitcase to help fund my trip. @spacexai Compile Amsterdam, Europe, Lisbon #Meridian with @StellarOrg @BuildOnStellar, and @EFDevcon India. 22 sponsor positions, spots start at $45.", stat: "1.5 mil visitas, 25 me gusta" },
          { handle: "@coinempress", url: "https://x.com/coinempress/status/2096943568208146499", group: "suitcase", place: "Singapur", body: "18 espacios en la maleta desde $125 USDC para TOKEN2049 Singapur.", stat: "54 mil visitas, reunió $3,000" },
          { handle: "@priyansh0327", url: "https://x.com/priyansh0327/status/2099796673522483585", group: "suitcase", place: "India", body: "Subastó 14 espacios en la maleta para un tour de 10 países: Dubái, Singapur, Tokio, Berlín, Lisboa, Londres.", stat: "Puja desde $150" },
          { handle: "@nimsaraonline", url: "https://x.com/nimsaraonline/status/2100955502406512791", group: "suitcase", place: "Bombay", body: "18 espacios en una maleta 3D desde $75 USDC para Devcon Bombay.", stat: "Desde $75 USDC" },
          { handle: "@Mr_TuanHoang", url: "https://x.com/Mr_TuanHoang/status/2104538631134151001", group: "suitcase", place: "Japón", body: "8 espacios en la maleta para un viaje de 14 días a Japón.", stat: "8 espacios" },
          { handle: "@xgfa16", url: "https://x.com/xgfa16/status/2099334153141657824", group: "suitcase", place: "Indonesia", body: "Vendió espacios en la ropa y la maleta, un anuncio andante, para Web3Week Asia en Yakarta.", stat: "Yakarta" },
          { handle: "@jurree", url: "https://x.com/jurree/status/2100199822640783763", group: "suitcase", place: "", body: "21 stickers en una subasta de 14 días para viajar mientras crea apps.", stat: "22 mil visitas" },
          { handle: "@VynseDev", url: "https://x.com/VynseDev/status/2092544016315306400", group: "laptop", place: "Francia", body: "10 stickers en un MacBook. Las marcas pagaron más de $20,000 a creadores a través de BrandMyLaptop.", stat: "10.4M visitas, 8 mil me gusta" },
          { handle: "@Mike_demo", url: "https://x.com/Mike_demo/status/2124881345729962252", group: "laptop", place: "EE. UU.", body: "Vendió 4 de 7 espacios en la laptop para AWS re:Invent, CloudFest y WordCamps.", stat: "Reunió $4,595 de $8,090" },
          { handle: "@arthur_gamby", url: "https://x.com/arthur_gamby/status/2112266783394496671", group: "laptop", place: "Francia", body: "11 espacios en un MacBook desde 295 EUR.", stat: "Desde 295 EUR" },
          { handle: "@chandanmettu", url: "https://x.com/chandanmettu/status/2093576380730765312", group: "laptop", place: "India", body: "Espacios en la tapa del MacBook, el iPhone y la mochila. El primer espacio de $100 se vendió.", stat: "Primer espacio vendido" },
          { handle: "@creativelyange", url: "https://x.com/creativelyange/status/2101751258780758110", group: "laptop", place: "Canadá y EE. UU.", body: "Armó un sitio propio para vender una grilla de stickers en un MacBook.", stat: "Grilla de MacBook" },
          { handle: "@ThomasJeu39", url: "https://x.com/ThomasJeu39/status/2092853336513114126", group: "laptop", place: "Nueva Zelanda", body: "Vende espacios en un MacBook y una mochila.", stat: "MacBook y mochila" },
          { handle: "@xxByte", url: "https://x.com/xxByte/status/2098368974538903867", group: "apparel", place: "Países Bajos", body: "Vendió 6 espacios para logos en una hoodie de hacking para One Conference y Hack The Hague.", stat: "6 espacios vendidos" },
          { handle: "@divvsaxena", url: "https://x.com/divvsaxena/status/2099511443439976765", group: "apparel", place: "", body: "14 espacios en la ropa durante 30 días, en videos y eventos tech. 5 startups pagaron $534.", stat: "2.6M visitas" },
          { handle: "@apurvajain24", url: "https://x.com/apurvajain24/status/2110000102966235632", group: "apparel", place: "", body: "13 espacios en el outfit desde $450 para Devcon.", stat: "46.4 mil visitas" },
          { handle: "@meowmeowwwxD", url: "https://x.com/meowmeowwwxD/status/2099854693338153207", group: "apparel", place: "Malasia", body: "25 espacios en un tote bag y una chaqueta para TOKEN2049 Singapur.", stat: "14.8 mil visitas" },
          { handle: "@soham_nayak04", url: "https://x.com/soham_nayak04/status/2093028359064436902", group: "apparel", place: "India", body: "8 espacios de logo y QR en una camiseta desde $50 para meetups y coworkings.", stat: "8.1 mil visitas" },
          { handle: "@rahulmalik_ai", url: "https://x.com/rahulmalik_ai/status/2098332144703807977", group: "apparel", place: "", body: "10 espacios en la espalda de una camiseta, de $29 a $999, para financiar un viaje de 6 ciudades.", stat: "$29 a $999" },
          { handle: "@shriyash_soni", url: "https://x.com/shriyash_soni/status/2099542804947251261", group: "apparel", place: "India", body: "Vende logos en la chaqueta para ETHGlobal Tokio y KBW Corea.", stat: "Tokio y Corea" },
          { handle: "@RVAClassic", url: "https://x.com/RVAClassic/status/2118597407533617384", group: "travel", place: "Vietnam", body: "Ganó 20 hackathons. Niveles de patrocinio de $1,500 a $2,000 para volar a Solana Breakpoint Londres.", stat: "11.7 mil visitas" },
          { handle: "@Nadirrr", url: "https://x.com/Nadirrr/status/2099561920298934550", group: "travel", place: "Arabia Saudita", body: "Subastó representar una marca por día en TOKEN2049 Singapur.", stat: "18.3 mil visitas" },
          { handle: "@Zetetzone", url: "https://x.com/Zetetzone/status/2116530642477281335", group: "travel", place: "Armenia", body: "Consiguió patrocinio para Breakpoint Londres y luego le rechazaron la visa del Reino Unido. Un motivo claro para liberar el apoyo por hitos.", stat: "15.8 mil visitas" },
          { handle: "@jessyfries", url: "https://x.com/jessyfries/status/1847213097259270271", group: "travel", place: "", body: "Pidió $900 para un vuelo a Devcon en X y al día siguiente había recibido $500.", stat: "$500 al día siguiente" },
          { handle: "@OhJay_001", url: "https://x.com/OhJay_001/status/1988747061206880359", group: "travel", place: "", body: "Busca patrocinio de viaje para Devcon Argentina a cambio de contenido.", stat: "41 mil visitas" },
          { handle: "@iyanda2234", url: "https://x.com/iyanda2234/status/2102002113635069957", group: "travel", place: "Kenia", body: "Revisor de GopherCon Africa que busca patrocinio para viajar a Kenia.", stat: "GopherCon Africa" },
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
          more: "Ver todos los casos",
          posts: [
            { name: "Sebastián Ceciliano", handle: "@Cbiux_04", initials: "SC", url: "https://x.com/Cbiux_04/status/2097382017813848559", body: "I'm selling ad space on my suitcase to help fund my trip. @spacexai Compile Amsterdam, Europe, Lisbon #Meridian with @StellarOrg @BuildOnStellar, and @EFDevcon India. 22 sponsor positions, spots start at $45.", replies: "5", reposts: "2", likes: "25", views: "1.5K" },
            { name: "Vincent", handle: "@VynseDev", initials: "V", url: "https://x.com/VynseDev/status/2092544016315306400", body: "I'm selling ad space on my MacBook. 10 sticker spots on the lid, live auction, 14 days. Except I don't own it yet, the auction buys it. Your logo travels with me and gets seen both online and IRL.", replies: "631", reposts: "211", likes: "8.1K", views: "10.4M" },
            { name: "Priyansh Jain", handle: "@priyansh0327", initials: "PJ", url: "https://x.com/priyansh0327/status/2099796673522483585", body: "I'm selling my suitcase body. Starts a 10-country tour: Dubai, Singapore, Tokyo, Sydney, Berlin, Lisbon, London, Paris, Zurich. Advertise your startup/brand on 14 spots of my suitcase. Bidding starts at $150.", replies: "3", quotes: "4", likes: "5", views: "6.5K" },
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
      proofLink: "Ver la prueba en Mainnet",
      a: { t: "Transparencia on-chain", p: "Cada aporte y cada liberación es una transacción de Stellar. Cada una enlaza a su hash en Stellar Expert.", link: "Abrir Stellar Expert" },
      b: { t: "Liberación por hito", p: "El USDC de un hito se mueve solo cuando se cumple su condición y quien patrocina aprueba la prueba." },
      c: { t: "Waytern no lo custodia", p: "El contrato guarda los fondos, no nosotros. Quienes patrocinan y quienes crean firman desde sus propias wallets." },
    },
    footer: {
      about: "Patrocina personas y proyectos reales. Tu apoyo queda protegido hasta que se aprueba la prueba.",
      product: "Producto", browse: "Ver campañas", start: "Crear una campaña", how: "Cómo funciona",
      trust: "Confianza", escrowTestnet: "Escrow", proof: "Prueba en Mainnet", docs: "Documentación", analytics: "Analíticas", explorer: "Stellar Expert",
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
