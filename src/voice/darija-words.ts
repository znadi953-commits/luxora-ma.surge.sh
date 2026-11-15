/* Words a professional Darija answer actually uses, and their real Arabic spelling.
 *
 * This is the second half of the voice fix (the first is src/voice/readable.ts). The dictionary in
 * lexicon.ts covers a conversation; an *answer* — the thing the agent hands a client — is a different
 * register: "l-khotawat b l-tartib", "l-ma3loumat l-asasya", "f d9ay9", "l-3ounwan". None of those
 * words were in the table, so the letter fallback spelled them out letter by letter and the Moroccan
 * voice read nonsense.
 *
 * THE RULE OF THIS FILE: only words that are actually Darija go in. French and English loanwords that
 * Moroccans say the French way — site, backend, réservation, menu, video, client, logo — are NOT here
 * on purpose: they stay in Latin (KEEP_LATIN in lexicon.ts) and the engine reads them the way the
 * person says them. Transliterating "backend" into Arabic letters produces "الباك اند", which is worse
 * than leaving it alone.
 *
 * Spelling, so the voice pronounces it right:
 *   • گ for the hard Moroccan g in a word that needs it; ك elsewhere (Darija writes both).
 *   • short vowels are not written (كتاب, not كيتاب).
 *   • a verb keeps the prefix it is said with: kay-, kat-, kan-, n-.
 */

export const ANSWER_WORDS: Record<string, string> = {
  /* ── the steps of an answer ───────────────────────────────────────────── */
  khotwa: "خطوة", khotawat: "خطوات", khatwa: "خطوة", tartib: "ترتيب",
  mokhtasar: "مختصر", mokhtasara: "مختصرة", ma3louma: "معلومة", ma3loumat: "معلومات",
  asasi: "أساسي", asasya: "أساسية", natija: "نتيجة", jawab: "جواب", soual: "سؤال", sual: "سؤال",
  mthala: "مثال", mthalan: "مثلا", mital: "مثال", amthila: "أمثلة",
  chrah: "شرح", chra7: "شرح", tachrih: "تشريح", khoulasa: "خلاصة", khlasa: "خلاصة",
  tafsil: "تفصيل", tafasil: "تفاصيل", no9ta: "نقطة", na9ta: "نقطة", no9at: "نقط",
  mlahada: "ملاحظة", mlahadat: "ملاحظات", sabab: "سبب", asbab: "أسباب",
  mawdo3: "موضوع", mawadi3: "مواضيع", mawqe3: "موقع", mizat: "ميزات", khasais: "خصائص",
  "3ayb": "عيب", "3youb": "عيوب",

  /* ── doing the work ───────────────────────────────────────────────────── */
  nsawb: "نصاوب", nsawbo: "نصاوبو", sawb: "صاوب", sawbt: "صاوبت", sawbna: "صاوبنا",
  katsawb: "كتصاوب", kansawb: "كنصاوب", msawb: "مصاوب", msawba: "مصاوبة",
  nbda: "نبدا", nbdao: "نبداو", nbdaou: "نبداو", bda: "بدا", bdit: "بديت", bdina: "بدينا",
  loula: "الأولى", tanya: "التانية", talta: "التالتة", rab3a: "الرابعة", khamsa: "الخامسة",
  kml: "كمل", kmlna: "كملنا", kamel: "كامل", kamla: "كاملة", kmlo: "كملو",
  zid: "زيد", zidt: "زدت", nzid: "نزيد", tzid: "تزيد",
  khdem: "خدم", khdmt: "خدمت", tkhdem: "تخدم", kankhdem: "كنخدم", khdamin: "خدامين",
  tsawb: "تصاوب", tsawbat: "تصاوبات", kaytsawb: "كيتصاوب", ytsawb: "يتصاوب",
  t9ra: "تقرا", "9ra": "قرا", "9rit": "قريت", n9ra: "نقرا", kay9ra: "كيقرا", kat9ra: "كتقرا",
  kteb: "كتب", ktbt: "كتبت", nkteb: "نكتب", kaykteb: "كيكتب", mktoub: "مكتوب",
  sift: "صيفط", siftli: "صيفطلي", nsift: "نصيفط", tsift: "تصيفط",
  "3tik": "عطيك", "3tini": "عطيني", "3tina": "عطينا", "3tani": "عطاني", n3tik: "نعطيك",
  warri: "وري", warini: "وريني", nwerri: "نوري", warrit: "وريت",
  jarreb: "جرب", jarrbt: "جربت", njarreb: "نجرب", jarrib: "جرب",
  "9bel": "قبل", ba3d: "بعد", mora: "مورا", daba: "دابا", had_l_wa9t: "هاد الوقت",
  ghadi: "غادي", ghadya: "غادية", ghadin: "غاديين",
  kan: "كان", kanet: "كانت", kanou: "كانو", kayn: "كاين", kayna: "كاينة", kaynin: "كاينين",
  weli: "ولى", kayweli: "كيوالي", wellat: "ولات", ywelli: "يولي", wela: "ولا",

  /* ── a shop, a client, a price ────────────────────────────────────────── */
  blassa: "بلاصة", blayat: "بلايص", f_blassa: "فبلاصة",
  atman: "الأتمان", taman: "تمن", atba9: "أطباق", taba9: "طبق",
  makla: "ماكلة", machroob: "مشروب", machroub: "مشروب", nwa3: "نواع", naw3: "نوع",
  "3ounwan": "عنوان", "3anawin": "عناوين", numrou: "نمرة", nimra: "نمرة", nimirat: "نمرات",
  tilifon: "تيليفون", tlifon: "تيليفون",
  twabla: "طابلة", tabla: "طابلة", tawabel: "طوابل",
  kharita: "خريطة", wqt: "وقت", wa9t: "وقت", wa9tach: "وقتاش", khdma: "خدمة",
  nachr: "نشر", nchr: "نشر", nachro: "نشرو", mo3ayna: "معاينة",
  dghat: "ضغط", kaydghat: "كيضغط", dghati: "ضغطي",
  zbon: "زبن", zbn: "زبن", mchat: "مشات", mcha: "مشى",
  "7sab": "حساب", "7sabek": "حسابك", souma: "سومة", soum: "سوم", si3r: "سعر",
  majjani: "مجاني", majjania: "مجانية", flous: "فلوس",

  /* ── things in the machine, said in Darija ────────────────────────────── */
  qaima: "قائمة", lista: "ليستة", tswira: "تصويرة", tsawer: "تصاور", tsawir: "تصاور",
  haja: "حاجة", "7aja": "حاجة", "7wayej": "حوايج", hwayej: "حوايج",
  chghol: "شغل", choghl: "شغل", khedma_dyal: "خدمة ديال",
  formulaire_d: "فورميلير", groupe: "مجموعة", groupes: "مجموعات", programme: "برنامج",

  /* ── the words that make it read like a person ────────────────────────── */
  iyeh: "إيه", iyyeh: "إيه", safi: "صافي", mzyan: "مزيان", mzyana: "مزيانة",
  mmnken: "ممكن", mumkin: "ممكن", momkin: "ممكن", yemken: "يمكن",
  komplet: "كومبلي", d9ay9: "دقايق", d9i9a: "دقيقة", d9ay9a: "دقيقة",
  sari3: "سريع", sari3a: "سريعة", chwiya: "شوية", chwia: "شوية",
  "3jab": "عجب", "3jbak": "عجبك", "3jbat": "عجبات", kay3jeb: "كيعجب", ma3ejbch: "معجبش",
  bghit: "بغيت", bghiti: "بغيتي", bghina: "بغينا", ila_bghiti: "إلا بغيتي",
  ghir: "غير", walakin: "ولكن", lakin: "لكن", aw: "أو", wla: "ولا",
  "7it": "حيت", hit: "حيت", "3lach": "علاش", "3lash": "علاش", bach: "باش", "7ta": "حتى",
  kifach: "كيفاش", kifash: "كيفاش", ch7al: "شحال", chhal: "شحال", "9adach": "قداش",
  fin: "فين", mnin: "منين", mni: "مني", wach: "واش",
  dyal: "ديال", dial: "ديال", dyalek: "ديالك", dyalna: "ديالنا", dyalou: "ديالو",
  hna: "هنا", tmma: "تمة", tama: "تمة",
  had: "هاد", hada: "هادا", hadi: "هادي", hadou: "هادو", hadak: "هادك",
  kola: "كل", kol: "كل", kolchi: "كلشي", kollo: "كلو",
  b7al: "بحال", bhal: "بحال", kif_ma: "كيف ما",
  zwin: "زوين", zwina: "زوينة", kbir: "كبير", kbira: "كبيرة", sghir: "صغير", sghira: "صغيرة",
  jdid: "جديد", jdida: "جديدة", "9dim": "قديم",
  s3ib: "صعيب", s3iba: "صعيبة", sahla: "ساهلة", sahl: "ساهل",
  mohim: "مهم", mohimma: "مهمة", aham: "أهم",
  bzzaf: "بزاف", bezzaf: "بزاف", kafi: "كافي", kifaya: "كفاية",
  mochkil: "مشكل", mchakil: "مشاكل", mochkila: "مشكلة", "7al": "حل",
  khass: "خاص", khassni: "خاصني", khassna: "خاصنا", khassk: "خاصك", khassek: "خاصك",
  "3ndi": "عندي", "3ndek": "عندك", "3ndna": "عندنا", "3ndo": "عندو", "3ndha": "عندها", "3ndhom": "عندهم",
  "3andi": "عندي", "3andek": "عندك", "3andna": "عندنا", "3andou": "عندو",
  m3a: "مع", m3ak: "معاك", m3ana: "معانا", m3ah: "معاه",
  "3la": "على", "3lih": "عليه", "3liha": "عليها", "3lihom": "عليهم", "3lik": "عليك",
  mn: "من", men: "من", fih: "فيه", fiha: "فيها", fihom: "فيهم",
  lli: "اللي", illi: "اللي", dak: "داك", dik: "ديك", dok: "دوك",
  ba9i: "باقي", ba9ya: "باقية", mazal: "مازال", mazala: "مازالة", sala: "سالا", salat: "سالات",
  wjdt: "وجدت", wjd: "وجد", mwjoud: "موجود", mwjouda: "موجودة",
  n9der: "نقدر", n9dr: "نقدر", n9drou: "نقدرو", t9der: "تقدر", y9der: "يقدر", nqder: "نقدر",
  ndir: "ندير", ndiro: "نديرو", tdir: "تدير", dir: "دير", dert: "درت", darna: "درنا",
  kaydir: "كيدير", kandir: "كندير", kaydiro: "كيديرو",
  chouf: "شوف", chuf: "شوف", chft: "شفت", nchouf: "نشوف", katshouf: "كتشوف",
  jawab_sari3: "جواب سريع", "3awd": "عاود", "3awdha": "عاودها", n3awd: "نعاود",
  "3reft": "عرفت", n3ref: "نعرف", t3ref: "تعرف", ma3reftch: "ماعرفتش", "3aref": "عارف",
  fhemt: "فهمت", nfhem: "نفهم", tfhem: "تفهم", fahm: "فاهم",
  ban: "بان", kayban: "كيبان", kiban: "كيبان",

  /* ── the words the letter table was still mangling in a real answer ────── */
  weqt: "وقت", we9t: "وقت", "9sir": "قصير", "9sira": "قصيرة", wajed: "واجد", wajd: "واجد",
  i7tirafi: "احترافي", i7tirafia: "احترافية", i7tiraf: "احتراف", "7ssen": "حسن", "7sen": "حسن", 
  monafissin: "منافسين", monafis: "منافس", content: "كونتينت", asmina: "أثمان", atmana: "أثمان",
  dirassa: "دراسة", tahyi2: "تحضير", tahyi: "تحضير", mari7la: "مرحبا", mrhba: "مرحبا",
  specialite: "تخصص", sandou9: "صندوق", ta9dim: "تقديم", "3ard": "عرض", "3roud": "عروض",
  resultat: "نتيجة", natija_finale: "النتيجة النهائية", mobaraka: "مبروكة", bravo: "مبروك",
  deployement: "ديبلويمون", deploy: "ديبلوي", puble: "ببلي", publikasi: "نشر",
};
