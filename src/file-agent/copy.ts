import type { Lang } from "@/i18n/lang";
import type { ConversionNote } from "./formats";

export type FileAgentError =
  | "invalid_file"
  | "invalid_target"
  | "too_large"
  | "too_many_pages"
  | "too_many_pixels"
  | "no_text"
  | "flat_json_required"
  | "output_too_large"
  | "conversion_failed"
  | "rate_limited"
  | "network"
  | "no_file"
  | "no_target";

export type FileAgentCopy = {
  head: { kicker: string; title: string; accent: string; lead: string };
  facts: { formats: string; model: string; limit: string; tool: string };
  form: {
    drop: string;
    dropActive: string;
    browse: string;
    accept: string;
    selected: string;
    change: string;
    target: string;
    convert: string;
    converting: string;
    reset: string;
  };
  result: { title: string; download: string; again: string; tool: string; size: string; pages: string };
  matrix: { title: string; lead: string; source: string; targets: string };
  engines: { title: string; cards: { title: string; body: string; cannot: string }[] };
  limits: { title: string; lines: string[] };
  notes: Record<ConversionNote, string>;
  errors: Record<FileAgentError, string>;
};

export const FILE_AGENT_COPY: Record<Lang, FileAgentCopy> = {
  fr: {
    head: {
      kicker: "ZIN Convert · agent fichiers déterministe",
      title: "Un fichier entre.",
      accent: "Le bon format sort.",
      lead: "Images, PDF, Word, Excel, PowerPoint et données : choisissez une cible proposée par une liste fermée. Une fonction nommée exécute la conversion ; aucun modèle IA ne réécrit votre contenu.",
    },
    facts: {
      formats: "{count} formats d’entrée",
      model: "0 modèle IA",
      limit: "{max} Mo par fichier",
      tool: "Fonction affichée au résultat",
    },
    form: {
      drop: "Déposez un fichier ici",
      dropActive: "Relâchez pour choisir ce fichier",
      browse: "Choisir un fichier",
      accept: "PNG, JPG, WEBP, SVG, PDF, Office, TXT, MD, CSV ou JSON · {max} Mo maximum",
      selected: "Fichier sélectionné",
      change: "Changer de fichier",
      target: "Format de sortie",
      convert: "Convertir maintenant",
      converting: "Conversion en cours…",
      reset: "Recommencer",
    },
    result: { title: "Fichier converti", download: "Télécharger le résultat", again: "Convertir un autre fichier", tool: "Fonction exécutée", size: "Taille réelle", pages: "Éléments traités : {count}" },
    matrix: {
      title: "La matrice complète, sans cases vides déguisées",
      lead: "Chaque cible ci-dessous correspond à une route de l’API et à un moteur exécutable. Les cibles absentes sont refusées au lieu d’être simulées.",
      source: "Source",
      targets: "Cibles réellement disponibles",
    },
    engines: {
      title: "Les moteurs et leurs limites",
      cards: [
        { title: "Images · sharp + canvas", body: "Réencodage PNG/JPG/WEBP, rasterisation SVG et création d’une page PDF à la taille calculée.", cannot: "Ne fait pas : vectorisation d’une photo, OCR, restauration d’image ou conservation des animations." },
        { title: "PDF · pdfjs + canvas", body: "Rendu des pages en images et extraction du texte déjà présent. Les PDF produits depuis du texte sont repaginés avec une police incorporée.", cannot: "Ne fait pas : OCR d’un scan, formulaire PDF, signature, ou reproduction exacte de la mise en page d’un document bureautique." },
        { title: "Office · office-oxide + SheetJS + docx", body: "Lecture des six formats Office, modernisation DOC/XLS/PPT, export des valeurs et reconstruction de DOCX/PPTX depuis du texte.", cannot: "Ne fait pas : export vers DOC/XLS/PPT, exécution ou conservation garantie des macros, recalcul des formules, ou fidélité parfaite des objets complexes." },
        { title: "Exécution · serveur Zin", body: "Le fichier est traité pour cette requête, sans appel à un service d’IA. Les conversions Office qui exigent un chemin temporaire le suppriment en finally.", cannot: "Ne fait pas : stockage en bibliothèque, partage public, traitement par lots illimité ou promesse de confidentialité d’un fichier que vous n’êtes pas autorisé à envoyer." },
      ],
    },
    limits: {
      title: "À savoir avant de convertir",
      lines: [
        "Un PDF scanné peut devenir des images, mais pas du texte sans OCR : la conversion texte répond no_text au lieu de fabriquer un contenu.",
        "La sortie PDF/DOCX/PPTX depuis du texte est reconstruite et repaginée. Les numéros de pages et de diapositives sont calculés ; la mise en page d’origine n’est pas clonée.",
        "Un PDF de plusieurs pages converti en images produit un ZIP. Un classeur de plusieurs feuilles converti en CSV produit également un ZIP de fichiers CSV.",
        "JSON → CSV/XLSX demande un tableau d’objets plats, ou un objet dont chaque propriété contient un tel tableau. Les structures imbriquées restent exportables en TXT/MD/HTML/PDF.",
        "Limites du service : {max} Mo en entrée, 1 million de caractères, 100 pages ou blocs de texte, 40 pages pour le rendu PDF en images et 40 millions de pixels par image.",
        "Vous restez responsable du droit de traiter le fichier. N’envoyez ni mot de passe, ni clé privée, ni document que vous n’avez pas le droit de transmettre.",
      ],
    },
    notes: {
      raster: "Réencodage réel. JPEG supprime la transparence ; une animation éventuelle est réduite à sa première image.",
      svgRaster: "Le SVG est rasterisé : scripts, liens interactifs et animations ne sont pas conservés.",
      imagePdf: "Une page PDF est calculée depuis l’image. Aucun texte n’est inventé et aucun OCR n’est appliqué.",
      pdfImages: "Chaque page est réellement rendue en image ; plusieurs pages sont regroupées dans un ZIP.",
      pdfImagesZip: "Le résultat est un ZIP contenant une image par page, avec des noms calculés dans l’ordre du document.",
      pdfText: "Seul le texte existant est extrait. Pas d’OCR ; les colonnes et la mise en page peuvent se simplifier.",
      officeModern: "Le contenu est converti vers le format Office moderne. Macros, objets complexes et mise en page fine ne sont pas garantis.",
      officeText: "Le texte et les tableaux sont extraits ; images, commentaires et mise en page ne sont pas conservés.",
      workbook: "Les valeurs et feuilles sont exportées. Les formules ne sont pas recalculées et les macros ne sont pas conservées.",
      workbookZip: "Le classeur contient plusieurs feuilles : le ZIP contient un CSV réel par feuille.",
      textPdf: "Nouveau PDF repaginé avec texte sélectionnable et police incorporée ; la mise en page d’origine n’est pas reproduite.",
      docx: "Nouveau DOCX reconstruit depuis le texte extrait ; styles, images et mise en page d’origine ne sont pas conservés.",
      pptx: "Nouvelles diapositives reconstruites depuis le texte ; le design et les objets d’origine ne sont pas conservés.",
      markup: "Le contenu est transformé, pas simplement renommé. Le HTML produit est nettoyé et autonome.",
      jsonText: "Le JSON est validé puis réécrit en UTF-8 avec indentation ; sa structure n’est pas modifiée.",
    },
    errors: {
      invalid_file: "Ce fichier est vide, illisible, d’un format non accepté, ou son contenu ne correspond pas à son extension.",
      invalid_target: "Cette conversion n’est pas dans la liste des moteurs disponibles. Choisissez une cible affichée.",
      too_large: "Le fichier ou son texte dépasse la limite du service. Réduisez-le avant de réessayer.",
      too_many_pages: "Le document dépasse la limite de pages ou de blocs traitée par ce moteur.",
      too_many_pixels: "L’image dépasse la limite de 40 millions de pixels.",
      no_text: "Aucun texte exploitable n’a été trouvé. Pour un scan, utilisez la sortie image : il n’y a pas d’OCR ici.",
      flat_json_required: "Pour CSV/XLSX, fournissez un tableau d’objets plats ou un objet de tableaux ; ce JSON imbriqué ne forme pas un tableau.",
      output_too_large: "Le résultat dépasse la limite de sortie. Choisissez un format plus compact ou divisez le document.",
      conversion_failed: "Le moteur n’a pas pu convertir ce fichier. Le fichier peut être protégé, endommagé ou contenir un objet non pris en charge.",
      rate_limited: "Trop de conversions rapprochées depuis cette connexion. Réessayez dans quelques minutes.",
      network: "La requête n’a pas abouti. Vérifiez la connexion puis réessayez ; aucun résultat n’a été créé.",
      no_file: "Choisissez d’abord un fichier.",
      no_target: "Choisissez un format de sortie.",
    },
  },
  en: {
    head: {
      kicker: "ZIN Convert · deterministic file agent",
      title: "A file goes in.",
      accent: "The right format comes out.",
      lead: "Images, PDF, Word, Excel, PowerPoint and data: pick a target from a closed list. A named function performs the conversion; no AI model rewrites your content.",
    },
    facts: { formats: "{count} input formats", model: "0 AI models", limit: "{max} MB per file", tool: "Function named in the result" },
    form: {
      drop: "Drop a file here",
      dropActive: "Release to select this file",
      browse: "Choose a file",
      accept: "PNG, JPG, WEBP, SVG, PDF, Office, TXT, MD, CSV or JSON · up to {max} MB",
      selected: "Selected file",
      change: "Change file",
      target: "Output format",
      convert: "Convert now",
      converting: "Converting…",
      reset: "Start over",
    },
    result: { title: "File converted", download: "Download result", again: "Convert another file", tool: "Executed function", size: "Actual size", pages: "Items processed: {count}" },
    matrix: {
      title: "The full matrix, with no disguised empty boxes",
      lead: "Every target below maps to an API route and an executable engine. Missing targets are refused instead of simulated.",
      source: "Source",
      targets: "Actually available targets",
    },
    engines: {
      title: "Engines and their limits",
      cards: [
        { title: "Images · sharp + canvas", body: "PNG/JPG/WEBP re-encoding, SVG rasterisation and a computed one-page PDF.", cannot: "Does not: vectorise a photo, run OCR, restore an image or preserve animations." },
        { title: "PDF · pdfjs + canvas", body: "Page rendering to images and extraction of existing text. Text-generated PDFs are repaginated with an embedded font.", cannot: "Does not: OCR a scan, fill PDF forms, sign documents or exactly reproduce an Office layout." },
        { title: "Office · office-oxide + SheetJS + docx", body: "Reads all six Office formats, modernises DOC/XLS/PPT, exports values and rebuilds DOCX/PPTX from text.", cannot: "Does not: export to DOC/XLS/PPT, run or guarantee preservation of macros, recalculate formulas or perfectly retain complex objects." },
        { title: "Execution · Zin server", body: "The file is processed for this request without calling an AI service. Office conversions that need a temporary path delete it in a finally block.", cannot: "Does not: add files to a library, make them public, provide unlimited batch work or authorise you to upload somebody else’s document." },
      ],
    },
    limits: {
      title: "Before you convert",
      lines: [
        "A scanned PDF can become images, but not text without OCR: a text conversion returns no_text rather than inventing content.",
        "Text-to-PDF/DOCX/PPTX output is rebuilt and repaginated. Page and slide numbers are computed; the original layout is not cloned.",
        "A multi-page PDF converted to images produces a ZIP. A multi-sheet workbook converted to CSV also produces a ZIP of CSV files.",
        "JSON → CSV/XLSX requires an array of flat objects, or an object whose properties contain such arrays. Nested structures can still be exported to TXT/MD/HTML/PDF.",
        "Service limits: {max} MB input, 1 million characters, 100 text pages or blocks, 40 pages for PDF-to-image rendering and 40 million pixels per image.",
        "You remain responsible for your right to process the file. Do not send passwords, private keys or documents you are not allowed to transmit.",
      ],
    },
    notes: {
      raster: "Real re-encoding. JPEG removes transparency; an animated input is reduced to its first frame.",
      svgRaster: "The SVG is rasterised: scripts, interactive links and animations are not preserved.",
      imagePdf: "One PDF page is computed from the image. No text is invented and no OCR is applied.",
      pdfImages: "Every page is actually rendered; multiple pages are packaged in a ZIP.",
      pdfImagesZip: "The result is a ZIP with one image per page, named in computed document order.",
      pdfText: "Only existing text is extracted. No OCR; columns and layout may become simpler.",
      officeModern: "Content is converted to modern Office format. Macros, complex objects and fine layout are not guaranteed.",
      officeText: "Text and tables are extracted; images, comments and layout are not preserved.",
      workbook: "Values and sheets are exported. Formulas are not recalculated and macros are not preserved.",
      workbookZip: "The workbook has several sheets: the ZIP contains one real CSV per sheet.",
      textPdf: "A new repaginated PDF with selectable text and an embedded font; the original layout is not reproduced.",
      docx: "A new DOCX rebuilt from extracted text; original styles, images and layout are not preserved.",
      pptx: "New slides rebuilt from text; the original design and objects are not preserved.",
      markup: "Content is transformed, not merely renamed. The generated HTML is sanitised and self-contained.",
      jsonText: "JSON is validated and written back as indented UTF-8; its structure is unchanged.",
    },
    errors: {
      invalid_file: "The file is empty, unreadable, unsupported, or its bytes do not match its extension.",
      invalid_target: "That conversion is not in the available engine list. Pick one of the displayed targets.",
      too_large: "The file or its text exceeds the service limit. Reduce it and try again.",
      too_many_pages: "The document exceeds this engine’s page or block limit.",
      too_many_pixels: "The image exceeds the 40-million-pixel limit.",
      no_text: "No usable text was found. For a scan, choose an image output: there is no OCR here.",
      flat_json_required: "For CSV/XLSX, provide an array of flat objects or an object of arrays; this nested JSON is not a table.",
      output_too_large: "The result exceeds the output limit. Choose a more compact format or split the document.",
      conversion_failed: "The engine could not convert this file. It may be protected, damaged or contain an unsupported object.",
      rate_limited: "Too many conversions from this connection. Try again in a few minutes.",
      network: "The request did not complete. Check the connection and try again; no result was created.",
      no_file: "Choose a file first.",
      no_target: "Choose an output format.",
    },
  },
  ar: {
    head: {
      kicker: "ZIN Convert · وكيل ملفات حتمي",
      title: "ملف يدخل.",
      accent: "والصيغة المناسبة تخرج.",
      lead: "صور وPDF وWord وExcel وPowerPoint وبيانات: اختر صيغة هدف من قائمة مغلقة. تنفّذ دالة معلنة التحويل، ولا يعيد أي نموذج ذكاء اصطناعي كتابة المحتوى.",
    },
    facts: { formats: "{count} صيغة إدخال", model: "لا نموذج ذكاء اصطناعي", limit: "{max} ميغابايت لكل ملف", tool: "اسم الدالة يظهر مع النتيجة" },
    form: {
      drop: "أفلت ملفاً هنا",
      dropActive: "اترك الملف لاختياره",
      browse: "اختر ملفاً",
      accept: "PNG أو JPG أو WEBP أو SVG أو PDF أو Office أو TXT أو MD أو CSV أو JSON · بحد أقصى {max} ميغابايت",
      selected: "الملف المختار",
      change: "تغيير الملف",
      target: "صيغة الإخراج",
      convert: "حوّل الآن",
      converting: "جارٍ التحويل…",
      reset: "ابدأ من جديد",
    },
    result: { title: "تم تحويل الملف", download: "تنزيل النتيجة", again: "تحويل ملف آخر", tool: "الدالة المنفذة", size: "الحجم الفعلي", pages: "العناصر المعالجة: {count}" },
    matrix: {
      title: "المصفوفة كاملة، بلا خيارات شكلية",
      lead: "كل هدف أدناه مرتبط بمسار API ومحرك قابل للتنفيذ. الأهداف غير الموجودة تُرفض ولا تُحاكى.",
      source: "المصدر",
      targets: "الأهداف المتاحة فعلاً",
    },
    engines: {
      title: "المحركات وحدودها",
      cards: [
        { title: "الصور · sharp + canvas", body: "إعادة ترميز PNG/JPG/WEBP وتحويل SVG إلى صورة نقطية وإنشاء صفحة PDF محسوبة.", cannot: "لا يفعل: تحويل الصورة إلى متجهات، أو OCR، أو ترميم الصور، أو الحفاظ على الحركة." },
        { title: "PDF · pdfjs + canvas", body: "تصيير الصفحات إلى صور واستخراج النص الموجود. ملفات PDF المنشأة من النص تُرقّم وتُضمّن خطها.", cannot: "لا يفعل: OCR للمستندات الممسوحة، أو تعبئة النماذج، أو التوقيع، أو نسخ تخطيط Office بدقة." },
        { title: "Office · office-oxide + SheetJS + docx", body: "قراءة صيغ Office الست، وتحديث DOC/XLS/PPT، وتصدير القيم، وإعادة بناء DOCX/PPTX من النص.", cannot: "لا يفعل: التصدير إلى DOC/XLS/PPT، أو تشغيل وحدات الماكرو أو ضمان حفظها، أو إعادة حساب الصيغ، أو حفظ الكائنات المعقدة بدقة كاملة." },
        { title: "التنفيذ · خادم Zin", body: "يُعالج الملف لهذا الطلب دون استدعاء خدمة ذكاء اصطناعي. تحويلات Office التي تحتاج مساراً مؤقتاً تحذفه داخل finally.", cannot: "لا يفعل: إضافة الملفات إلى مكتبة، أو نشرها، أو معالجة دفعات غير محدودة، أو منحك حق رفع مستند لا تملك إذنه." },
      ],
    },
    limits: {
      title: "قبل التحويل",
      lines: [
        "يمكن تحويل PDF الممسوح ضوئياً إلى صور، لكن لا يمكن استخراج نص منه دون OCR: يعيد التحويل النصي no_text بدلاً من اختلاق المحتوى.",
        "تُعاد كتابة مخرجات PDF/DOCX/PPTX من النص وتُرقّم صفحاتها أو شرائحها حسابياً؛ ولا يُستنسخ التخطيط الأصلي.",
        "ينتج عن تحويل PDF متعدد الصفحات إلى صور ملف ZIP. وينتج عن تحويل مصنف متعدد الأوراق إلى CSV ملف ZIP يضم ملفات CSV.",
        "يتطلب JSON → CSV/XLSX مصفوفة كائنات مسطحة، أو كائناً تتضمن خصائصه مثل هذه المصفوفات. ويمكن تصدير البنى المتداخلة إلى TXT/MD/HTML/PDF.",
        "حدود الخدمة: {max} ميغابايت للإدخال، ومليون حرف، و100 صفحة أو كتلة نصية، و40 صفحة لتحويل PDF إلى صور، و40 مليون بكسل للصورة.",
        "تبقى مسؤولاً عن حقك في معالجة الملف. لا ترسل كلمات مرور أو مفاتيح خاصة أو مستندات لا يُسمح لك بنقلها.",
      ],
    },
    notes: {
      raster: "إعادة ترميز حقيقية. يزيل JPEG الشفافية؛ وتُختزل الصورة المتحركة إلى إطارها الأول.",
      svgRaster: "يُحوّل SVG إلى صورة نقطية؛ ولا تُحفظ البرامج النصية أو الروابط التفاعلية أو الحركة.",
      imagePdf: "تُحسب صفحة PDF واحدة من الصورة. لا يُختلق نص ولا يُستخدم OCR.",
      pdfImages: "تُصيّر كل صفحة فعلياً إلى صورة؛ وتوضع الصفحات المتعددة داخل ZIP.",
      pdfImagesZip: "النتيجة ملف ZIP يضم صورة لكل صفحة، بأسماء محسوبة حسب ترتيب المستند.",
      pdfText: "يُستخرج النص الموجود فقط. لا OCR؛ وقد تتبسط الأعمدة والتخطيط.",
      officeModern: "يُحوّل المحتوى إلى صيغة Office حديثة. لا يُضمن حفظ وحدات الماكرو أو الكائنات المعقدة أو التخطيط الدقيق.",
      officeText: "يُستخرج النص والجداول؛ ولا تُحفظ الصور أو التعليقات أو التخطيط.",
      workbook: "تُصدّر القيم والأوراق. لا تُعاد حساب الصيغ ولا تُحفظ وحدات الماكرو.",
      workbookZip: "يضم المصنف عدة أوراق: يحتوي ZIP على ملف CSV حقيقي لكل ورقة.",
      textPdf: "ملف PDF جديد مرقّم بنص قابل للتحديد وخط مضمّن؛ ولا يُعاد إنتاج التخطيط الأصلي.",
      docx: "ملف DOCX جديد يُبنى من النص المستخرج؛ ولا تُحفظ الأنماط أو الصور أو التخطيط الأصلي.",
      pptx: "شرائح جديدة تُبنى من النص؛ ولا يُحفظ التصميم أو الكائنات الأصلية.",
      markup: "يُحوّل المحتوى فعلاً ولا يُعاد تسميته فقط. ويُنظّف HTML الناتج ويكون مستقلاً.",
      jsonText: "يُتحقق من JSON ثم يُكتب من جديد بترميز UTF-8 وبتنسيق واضح دون تغيير بنيته.",
    },
    errors: {
      invalid_file: "الملف فارغ أو غير مقروء أو غير مدعوم، أو محتواه لا يطابق امتداده.",
      invalid_target: "هذا التحويل غير موجود في قائمة المحركات. اختر أحد الأهداف المعروضة.",
      too_large: "يتجاوز الملف أو نصه حد الخدمة. قلّصه ثم أعد المحاولة.",
      too_many_pages: "يتجاوز المستند حد الصفحات أو الكتل الذي يعالجه هذا المحرك.",
      too_many_pixels: "تتجاوز الصورة حد 40 مليون بكسل.",
      no_text: "لم يُعثر على نص قابل للاستخدام. للمستند الممسوح اختر صورة؛ لا توجد خدمة OCR هنا.",
      flat_json_required: "للتصدير إلى CSV/XLSX، أرسل مصفوفة كائنات مسطحة أو كائناً من المصفوفات؛ هذا JSON المتداخل ليس جدولاً.",
      output_too_large: "تتجاوز النتيجة حد الإخراج. اختر صيغة أصغر أو قسّم المستند.",
      conversion_failed: "تعذر على المحرك تحويل الملف. قد يكون محمياً أو تالفاً أو يتضمن كائناً غير مدعوم.",
      rate_limited: "تحويلات كثيرة متقاربة من هذا الاتصال. أعد المحاولة بعد دقائق.",
      network: "لم يكتمل الطلب. تحقق من الاتصال وأعد المحاولة؛ لم تُنشأ نتيجة.",
      no_file: "اختر ملفاً أولاً.",
      no_target: "اختر صيغة الإخراج.",
    },
  },
};
