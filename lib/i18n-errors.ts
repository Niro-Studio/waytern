import type { Lang } from "@/lib/i18n";

/** Spanish text for the validation and API messages the forms can show. Unknown messages stay as they are. */
const ES: Record<string, string> = {
  "Too many requests. Wait a moment and try again.": "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
  "Sign in with your wallet to do this.": "Inicia sesión con tu wallet para hacer esto.",
  "Only the builder who created this campaign can change it.": "Solo quien creó esta campaña puede cambiarla.",
  "This campaign was cancelled, so it cannot be sponsored.": "Esta campaña fue cancelada, así que no se puede patrocinar.",
  "This campaign was cancelled and can no longer be changed.": "Esta campaña fue cancelada y ya no se puede cambiar.",
  "This campaign already has funded or reserved milestones, so only the description, cover image, event link and evidence link can change. Amounts, milestones and release conditions stay fixed to protect sponsors.":
    "Esta campaña ya tiene hitos financiados o reservados, así que solo se pueden cambiar la descripción, la portada, el enlace del evento y el enlace de evidencia. Los montos, los hitos y las condiciones de liberación quedan fijos para proteger a quienes patrocinan.",
  "This campaign has funded or reserved milestones, so it cannot be cancelled. The USDC stays in escrow until each milestone is released.":
    "Esta campaña tiene hitos financiados o reservados, así que no se puede cancelar. El USDC queda en escrow hasta que se libere cada hito.",
  "This address has no profile.": "Esta dirección no tiene perfil.",
  "Choose a role.": "Elige un rol.",
  "Enter a name of at least 2 characters.": "Escribe un nombre de al menos 2 caracteres.",
  "The name must be 60 characters or fewer.": "El nombre debe tener 60 caracteres o menos.",
  "The bio must be 600 characters or fewer.": "La bio debe tener 600 caracteres o menos.",
  "The story photo must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.": "La foto de tu historia debe ser un enlace https o una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "Enter the Instagram handle without @, up to 30 letters, numbers, dots or underscores.": "Escribe el usuario de Instagram sin @, hasta 30 letras, números, puntos o guiones bajos.",
  "Enter a LinkedIn profile link, for example https://linkedin.com/in/your-name.": "Escribe un enlace de perfil de LinkedIn, por ejemplo https://linkedin.com/in/tu-nombre.",
  "Enter the GitHub username without @.": "Escribe el usuario de GitHub sin @.",
  "The avatar must be an https URL.": "El avatar debe ser una URL https.",
  "The website must be an https URL.": "El sitio web debe ser una URL https.",
  "Enter the X handle without @, up to 15 letters, numbers or underscores.": "Escribe el usuario de X sin @, hasta 15 letras, números o guiones bajos.",
  "Enter your name.": "Escribe tu nombre.",
  "Name must be 80 characters or fewer.": "El nombre debe tener 80 caracteres o menos.",
  "Enter the event name.": "Escribe el nombre del evento.",
  "Event name must be 80 characters or fewer.": "El nombre del evento debe tener 80 caracteres o menos.",
  "Enter the event URL.": "Escribe la URL del evento.",
  "Event URL must be an http(s) URL.": "La URL del evento debe ser http(s).",
  "Event URL must start with http:// or https://.": "La URL del evento debe empezar con http:// o https://.",
  "Enter the location.": "Escribe la ubicación.",
  "Location must be 80 characters or fewer.": "La ubicación debe tener 80 caracteres o menos.",
  "Describe the trip in a sentence or two.": "Describe el viaje en una o dos frases.",
  "Describe the campaign in a sentence or two.": "Describe la campaña en una o dos frases.",
  "Enter a deadline.": "Elige una fecha límite.",
  "The deadline is not a valid date.": "La fecha límite no es una fecha válida.",
  "The deadline must be in the future.": "La fecha límite debe estar en el futuro.",
  "The deadline must be within 1 year.": "La fecha límite debe estar dentro de 1 año.",
  "Add at least one spot.": "Agrega al menos un spot.",
  "A campaign can have at most 12 spots.": "Una campaña puede tener como máximo 12 spots.",
  "A campaign can have at most 10 milestones.": "Una campaña puede tener como máximo 10 hitos.",
  "Enter a spot name.": "Escribe el nombre del spot.",
  "Spot names must be 80 characters or fewer.": "Los nombres de spot deben tener 80 caracteres o menos.",
  "Describe what this spot covers.": "Describe qué cubre este spot.",
  "What the spot covers must be 280 characters or fewer.": "Lo que cubre el spot debe tener 280 caracteres o menos.",
  "Describe what the sponsor gets.": "Describe qué recibe quien patrocina.",
  "What the sponsor gets must be 280 characters or fewer.": "Lo que recibe quien patrocina debe tener 280 caracteres o menos.",
  "Enter a spot price in USDC.": "Escribe un precio en USDC.",
  "Enter a budget in USDC.": "Escribe un presupuesto en USDC.",
  "Spot prices must be greater than 0 USDC.": "Los precios deben ser mayores que 0 USDC.",
  "Budget must be greater than 0 USDC.": "El presupuesto debe ser mayor que 0 USDC.",
  "Spot prices in this MVP are capped at 1,000,000 USDC.": "En este MVP los precios tienen un tope de 1,000,000 USDC.",
  "The trip budget in this MVP is capped at 1,000,000 USDC.": "En este MVP el presupuesto tiene un tope de 1,000,000 USDC.",
  "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.":
    "El presupuesto del viaje debe ser al menos la suma de los precios de los spots. El presupuesto es el viaje completo; los spots son lo que todavía falta.",
  "Enter a public eligibility link.": "Escribe un enlace público de elegibilidad.",
  "Eligibility evidence URL must be an http(s) URL.": "El enlace de elegibilidad debe ser http(s).",
  "Eligibility evidence URL must start with http:// or https://.": "El enlace de elegibilidad debe empezar con http:// o https://.",
  "Describe when the sponsor should release the USDC.": "Describe cuándo debe liberar el USDC quien patrocina.",
  "The release condition must be 1000 characters or fewer.": "La condición de liberación debe tener 1000 caracteres o menos.",
  "Describe when this milestone is released.": "Describe cuándo se libera este hito.",
  "Choose the type of proof.": "Elige el tipo de prueba.",
  "Choose at least one type of proof.": "Elige al menos un tipo de prueba.",
  "Choose up to three proof types.": "Elige hasta tres tipos de prueba.",
  "Enter a title.": "Escribe un título.",
  "The title must be 80 characters or fewer.": "El título debe tener 80 caracteres o menos.",
  "The description must be 5000 characters or fewer.": "La descripción debe tener 5000 caracteres o menos.",
  "The video link must be 500 characters or fewer.": "El enlace del video debe tener 500 caracteres o menos.",
  "The pitch video must be a secure https link (YouTube, Vimeo, Loom or another video page).": "El video de presentación debe ser un enlace seguro https (YouTube, Vimeo, Loom u otra página de video).",
  "The photo gallery must be a list of images.": "La galería de fotos debe ser una lista de imágenes.",
  "A campaign can have at most 6 gallery photos.": "Una campaña puede tener como máximo 6 fotos en la galería.",
  "Each gallery photo must be a link or an uploaded image.": "Cada foto de la galería debe ser un enlace o una imagen subida.",
  "Gallery photos cannot be SVG. Use PNG, JPEG, WebP or GIF.": "Las fotos de la galería no pueden ser SVG. Usa PNG, JPEG, WebP o GIF.",
  "Each uploaded gallery photo must be a PNG, JPEG, WebP or GIF under 500 KB.": "Cada foto subida debe ser PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "A gallery link must be 500 characters or fewer.": "Un enlace de la galería debe tener 500 caracteres o menos.",
  "Gallery links must be secure https URLs.": "Los enlaces de la galería deben ser URL seguras https.",
  "Supporting documents must be a list.": "Los documentos de respaldo deben ser una lista.",
  "A campaign can have at most 5 supporting documents.": "Una campaña puede tener como máximo 5 documentos de respaldo.",
  "Give each document a name of 2 to 80 characters.": "Ponle a cada documento un nombre de 2 a 80 caracteres.",
  "Uploaded documents must be a PDF under 600 KB or a PNG, JPEG, WebP or GIF image under 500 KB.": "Los documentos subidos deben ser un PDF de menos de 600 KB o una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "Document links must be secure https URLs.": "Los enlaces de los documentos deben ser URL seguras https.",
  "Links to SVG or HTML files are not accepted. Link to a PDF, an image or a page that is not a file download.": "No se aceptan enlaces a archivos SVG o HTML. Enlaza un PDF, una imagen o una página web.",
  "The cover image must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.": "La portada debe ser un enlace https o una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "The avatar must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.": "El avatar debe ser un enlace https o una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "The logo must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.": "El logo debe ser un enlace https o una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "The cover image cannot be an SVG. Use a PNG, JPEG, WebP or GIF image under 500 KB.": "La portada no puede ser un SVG. Usa una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "The avatar cannot be an SVG. Use a PNG, JPEG, WebP or GIF image under 500 KB.": "El avatar no puede ser un SVG. Usa una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "The logo cannot be an SVG. Use a PNG, JPEG, WebP or GIF image under 500 KB.": "El logo no puede ser un SVG. Usa una imagen PNG, JPEG, WebP o GIF de menos de 500 KB.",
  "Sign in with the wallet you are acting as.": "Inicia sesión con la wallet con la que estás actuando.",
  "The cover image URL is too long.": "La imagen de portada es demasiado grande.",
  "The logo URL is too long.": "La imagen del logo es demasiado grande.",
  "Cover image URL must be an http(s) URL.": "La URL de la portada debe ser http(s).",
  "Cover image URL must start with http:// or https://.": "La URL de la portada debe empezar con http:// o https://.",
  "Enter a valid Stellar address (starts with G, 56 characters).": "Escribe una dirección de Stellar válida (empieza con G, 56 caracteres).",
  "Sign with the wallet that owns this Stellar address.": "Firma con la wallet que es dueña de esta dirección de Stellar.",
  "This ownership proof has expired. Connect your wallet and try again.": "Esta prueba de propiedad venció. Conecta tu wallet e inténtalo de nuevo.",
  "This ownership proof was already used.": "Esta prueba de propiedad ya se usó.",
  "Invalid JSON": "JSON inválido",
  "The campaign was not saved.": "No se guardó la campaña.",
  "Choose a category that belongs to the campaign type.": "Elige una categoría que pertenezca al tipo de campaña.",
  "That address could not be loaded.": "No se pudo cargar esa dirección.",
  "The reservation was not created.": "No se creó la reserva.",
  "The request failed.": "Falló la solicitud.",
  "The wallet did not sign.": "La wallet no firmó.",
  "MetaMask on Stellar may require Mainnet and does not support this network. Use Varial.":
    "MetaMask en Stellar puede requerir Mainnet y no admite esta red. Usa Varial.",
  "The wallet did not connect.": "La wallet no se conectó.",
  "The wallet did not return a signature.": "La wallet no devolvió una firma.",
  "The campaign deadline has passed, so this spot cannot be reserved.": "La fecha límite de la campaña ya pasó, así que este spot no se puede reservar.",
  "The builder cannot sponsor their own spot.": "Quien crea la campaña no puede patrocinar su propio spot.",
  "Sponsoring isn't open on this preview yet.": "El patrocinio todavía no está abierto en esta vista previa.",
  "Signature cancelled. The spot was released and was not marked funded.": "Firma cancelada. El spot se liberó y no se marcó como financiado.",
  "The whole campaign can be funded only while no milestone has been sponsored. Sponsor a single milestone instead.":
    "La campaña completa se puede financiar solo mientras ningún hito tenga patrocinador. Patrocina un hito individual.",
  "The builder cannot sponsor their own campaign.": "Quien crea la campaña no puede patrocinar su propia campaña.",
  "The campaign deadline has passed, so it cannot be funded.": "La fecha límite de la campaña ya pasó, así que no se puede financiar.",
  "A whole-campaign escrow is deployed and funded once, from its first milestone.": "El escrow de campaña completa se despliega y se financia una sola vez, desde su primer hito.",
  "This milestone is in dispute. It cannot move until the dispute resolver decides.": "Este hito está en disputa. No puede avanzar hasta que quien resuelve disputas decida.",
  "A dispute can be opened only while the funds are held in escrow.": "Solo se puede abrir una disputa mientras los fondos están en escrow.",
  "A dispute is already open for this milestone.": "Ya hay una disputa abierta para este hito.",
  "Only the sponsor who funded this milestone can open a dispute.": "Solo quien financió este hito puede abrir una disputa.",
  "Only the dispute resolver can resolve this dispute.": "Solo el árbitro de la disputa puede resolverla.",
  "There is no open dispute to resolve.": "No hay ninguna disputa abierta para resolver.",
  "This dispute can no longer be resolved. The funds are not held in escrow.": "Esta disputa ya no se puede resolver. Los fondos no están en escrow.",
  "Choose how to resolve the dispute: refund the sponsor or release to the creator.": "Elige cómo resolver la disputa: devolver al sponsor o liberar al creador.",
  "The resolution transaction did not refund USDC to the sponsor. The dispute was not marked resolved.": "La transacción de resolución no devolvió USDC al sponsor. La disputa no se marcó como resuelta.",
  "The resolution transaction did not pay USDC to the creator. The dispute was not marked resolved.": "La transacción de resolución no pagó USDC al creador. La disputa no se marcó como resuelta.",
  "The note must be 280 characters or fewer.": "La nota debe tener 280 caracteres o menos.",
  "The reason must be 500 characters or fewer.": "El motivo debe tener 500 caracteres o menos.",
  "The recognition note must be 140 characters or fewer.": "La nota de reconocimiento debe tener 140 caracteres o menos.",
  "Explain the dispute in at least 10 characters.": "Explica la disputa con al menos 10 caracteres.",
  "Signature cancelled. Nothing was marked funded or disbursed.": "Firma cancelada. No se marcó nada como financiado ni liberado.",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Use at most 2 decimals/i, () => "Usa como máximo 2 decimales."],
];

export function localizeError(message: string, lang: Lang): string {
  if (lang === "en") return message;
  const exact = ES[message];
  if (exact) return exact;
  // zod joins several messages with a space
  const parts = Object.keys(ES).filter((key) => message.includes(key));
  if (parts.length > 0 && parts.join("").length >= message.replace(/\s/g, "").length - 4) {
    let out = message;
    for (const key of parts) out = out.replace(key, ES[key] ?? key);
    return out;
  }
  for (const [pattern, fn] of PATTERNS) {
    const match = message.match(pattern);
    if (match) return fn(match);
  }
  return message;
}
