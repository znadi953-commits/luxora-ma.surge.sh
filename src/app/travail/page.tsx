import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { Panneau } from "@/travail-ui/panneau";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/travail-ui/travail.css";

/* /travail — trois étapes : le CV se note, les offres se lisent, le dossier se prépare.
 *
 * La page est publique et ne coûte rien : aucune des trois fonctions n'appelle un modèle. Ce qui la
 * distingue d'un « agent de candidature » ordinaire, c'est ce qu'elle refuse — et le refus est écrit
 * dans le HTML, pas caché dans une infobulle :
 *
 *   1. elle n'ajoute jamais un chiffre à un CV (les trous restent « [to fill] ») ;
 *   2. elle ne fabrique aucune annonce (six sources publiques, nommées, en panne comprises) ;
 *   3. elle n'envoie rien (le statut n'a qu'une valeur : « à envoyer »).
 */

const TXT = {
  fr: {
    eyebrow: "Le travail · un CV, de vraies offres, un dossier, un suivi",
    h1: "Le CV se note, les offres se lisent, le dossier se prépare — et c'est vous qui envoyez.",
    lead: "Rien ici ne passe par un modèle : la note est une somme de neuf critères visibles, les annonces sortent d'API publiques avec leur lien et la date de la réponse, et la lettre de motivation cite les mots de l'annonce que le CV contient déjà. Ce qui manque reste écrit « [to fill] » — parce qu'un chiffre inventé dans un CV se paie en entretien.",
    cards: [
      {
        n: "1",
        titre: "Le CV se note",
        fait: "lit, compte les puces chiffrées, repère les sections, les dates, les liens ; rend une note sur 100 et cinq réécritures.",
        pas: "n'ajoute aucune expérience, aucun diplôme, aucun chiffre ; ne reformule pas le fond — il propose une forme et laisse le chiffre à remplir.",
      },
      {
        n: "2",
        titre: "Les offres se lisent",
        fait: "interroge Arbeitnow, Remotive, Jobicy, Himalayas, Remote OK, We Work Remotely ; rend titre, entreprise, lieu, lien, date, et vérifie que le lien répond encore.",
        pas: "ne fouille pas Emploi.ma, Rekrute ni LinkedIn (403 pour un serveur, aucune API publique) ; ne crée aucune annonce, et si une source tombe, elle s'affiche en panne. Ces six sources sont surtout techniques et à distance : pour un métier de commerce ou de bureau, les tableaux marocains restent à faire à la main, et la page donne leurs liens.",
      },
      {
        n: "3",
        titre: "Le dossier se prépare",
        fait: "trouve le canal (e-mail présent dans l'annonce, sinon le formulaire), écrit l'objet, la lettre, la liste des pièces et les bloqueurs.",
        pas: "n'envoie rien : aucun envoi, aucun compte, aucun formulaire rempli. Un robot qui postule vingt fois en une nuit fait blacklister le candidat.",
      },
      {
        n: "4",
        titre: "Le suivi se calcule",
        fait: "garde les candidatures dans le navigateur du candidat, compte les envois et les réponses, et sort les relances dues (envoi + 7 jours sans réponse) — une soustraction de dates, pas une estimation.",
        pas: "ne stocke rien sur le serveur et n'écrit dans aucune base : un suivi de candidatures dit où quelqu'un cherche du travail, ce n'est pas au studio de le garder. Pas de date d'envoi, pas de relance — et la ligne le dit.",
      },
    ],
    h2: "Le guichet — trois boutons",
    h3: "Ce que ces trois étapes ne sont pas",
    p1: "Ce ne sont pas des modèles et ce ne sont pas des employés : ce sont trois fonctions de ce dépôt, et chacune dit son nom dans le journal. La note du CV est une somme, donc elle se discute ligne par ligne ; les annonces sont celles que six API publiques ont renvoyées à cette heure-là, avec les sources qu'elles ont refusées affichées à côté ; la lettre, enfin, n'affirme rien que le CV ne dise déjà.",
    p2: "La seule chose que ce guichet ne fera jamais, c'est envoyer à votre place. Postuler est un acte avec votre nom dessus : le module prépare, vous relisez, vous envoyez.",
    voir: "À voir aussi",
  },
  en: {
    eyebrow: "The work · one CV, real openings, a file, a tracker",
    h1: "The CV is scored, openings are read, the file is prepared — and you are the one who sends.",
    lead: "Nothing here goes through a model: the score is a sum of nine visible criteria, the openings come from public APIs with their link and the time of the answer, and the cover letter quotes the words of the ad that the CV already contains. Whatever is missing stays written “[to fill]” — an invented figure in a CV is paid for in the interview.",
    cards: [
      {
        n: "1",
        titre: "The CV is scored",
        fait: "reads it, counts quantified bullets, finds sections, dates and links; returns a score out of 100 and five rewrites.",
        pas: "adds no experience, no diploma, no figure; does not rewrite the substance — it proposes a shape and leaves the figure to be filled in.",
      },
      {
        n: "2",
        titre: "Openings are read",
        fait: "queries Arbeitnow, Remotive, Jobicy, Himalayas, Remote OK, We Work Remotely; returns title, company, place, link, date, and checks the link still answers.",
        pas: "does not crawl Emploi.ma, Rekrute or LinkedIn (403 to a server, no public API); invents no ad, and a source that is down is shown as down. These six sources lean technical and remote: for a shop-floor or office job, the Moroccan boards are still a manual step, and the page gives their links.",
      },
      {
        n: "3",
        titre: "The file is prepared",
        fait: "finds the channel (an e-mail inside the ad, otherwise the form), writes the subject, the letter, the attachment list and the blockers.",
        pas: "sends nothing: no mail, no account, no form filled in. A robot applying twenty times in a night gets the candidate blocked.",
      },
      {
        n: "4",
        titre: "The tracker computes",
        fait: "keeps applications in the candidate's own browser, counts what went out and what answered, and returns the follow-ups due (sent + 7 days, no answer) — a date subtraction, not a guess.",
        pas: "stores nothing on the server and writes to no database: an application tracker says where someone is looking for work, and that is not the studio's to keep. No sent date, no follow-up — and the row says so.",
      },
    ],
    h2: "The counter — three buttons",
    h3: "What these three steps are not",
    p1: "They are not models and not employees: they are three functions of this repository, and each names itself in the log. The CV score is a sum, so it can be argued line by line; the openings are what six public APIs returned at that hour, with the sources they refused shown next to them; the letter claims nothing the CV does not already say.",
    p2: "The one thing this counter will never do is send on your behalf. Applying is an act with your name on it: the module prepares, you read, you send.",
    voir: "Also worth seeing",
  },
  ar: {
    eyebrow: "العمل · سيرة، عروض حقيقية، ملف، ومتابعة",
    h1: "أربع خطوات وأربع دوالّ مسمّاة: السيرة تُنقَّط حسب سلّم ظاهر، والعروض تُقرأ من ستة مصادر عمومية، والملف يُجهَّز — وأنت من يضغط على الإرسال.",
    lead: "لا شيء هنا يمرّ عبر نموذج: النقطة هي مجموع تسعة معايير ظاهرة، والعروض تأتي من واجهات عمومية مع رابطها وتاريخ الجواب، والرسالة تقتبس كلمات الإعلان التي تحملها السيرة أصلًا. وما ينقص يبقى مكتوبًا «[to fill]» — لأن رقمًا مختلقًا في سيرة يُدفع ثمنه في المقابلة.",
    cards: [
      {
        n: "1",
        titre: "السيرة تُنقَّط",
        fait: "تقرأ وتحسب النقاط المرقّمة وتجد الأقسام والتواريخ والروابط؛ وتعطي نقطة من 100 وخمس صياغات مقترحة.",
        pas: "لا تضيف خبرة ولا شهادة ولا رقمًا؛ ولا تعيد كتابة المضمون — تقترح الشكل وتترك الرقم لتملأه أنت.",
      },
      {
        n: "2",
        titre: "العروض تُقرأ",
        fait: "تستجوب ستة مصادر عمومية؛ وتعيد العنوان والشركة والمكان والرابط والتاريخ، وتتحقق أن الرابط ما زال يجيب.",
        pas: "لا تزحف على Emploi.ma أو Rekrute أو LinkedIn (403 أمام خادم، ولا واجهة عمومية)؛ ولا تخلق أي إعلان، والمصدر المتوقف يظهر متوقفًا. هذه المصادر الستة تقنية وعن بُعد بالأساس: لوظائف التجارة أو المكتب، تبقى المنصات المغربية خطوة يدوية، والصفحة تعطي روابطها.",
      },
      {
        n: "3",
        titre: "الملف يُجهَّز",
        fait: "تجد القناة (بريد داخل الإعلان، وإلا الاستمارة)، وتكتب الموضوع والرسالة وقائمة المرفقات والعوائق.",
        pas: "لا ترسل شيئًا: لا بريد، ولا حساب، ولا استمارة. روبوت يترشح عشرين مرة في ليلة يجعل الشركات تحجب صاحبه.",
      },
      {
        n: "4",
        titre: "المتابعة تُحسب",
        fait: "تحفظ الترشحات في متصفح صاحبها، وتحسب ما أُرسل وما أجاب، وتُخرج المتابعات المستحقة (إرسال + 7 أيام بلا جواب) — طرح تواريخ، لا تقدير.",
        pas: "لا تخزّن شيئًا على الخادم ولا تكتب في أي قاعدة: متابعة الترشحات تقول أين يبحث الشخص عن عمل، وليس للاستوديو أن يحفظها. لا تاريخ إرسال، لا متابعة — والسطر يقول ذلك.",
      },
    ],
    h2: "الشبّاك — ثلاثة أزرار",
    h3: "ما ليست عليه هذه الخطوات",
    p1: "ليست نماذج ولا موظفين: هي ثلاث دوالّ في هذا المستودع، وكل واحدة تسمّي نفسها في السجل. نقطة السيرة مجموع، لذلك تُناقش سطرًا بسطر؛ والعروض هي ما أعادته ست واجهات عمومية في تلك الساعة، مع المصادر الرافضة معروضة إلى جانبها؛ والرسالة لا تدّعي شيئًا لا تقوله السيرة.",
    p2: "الشيء الوحيد الذي لن يفعله هذا الشبّاك أبدًا هو الإرسال نيابة عنك. الترشح فعل يحمل اسمك: الوحدة تجهّز، وأنت تقرأ وترسل.",
    voir: "انظر أيضًا",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].travail;
  return { title: m.title, description: m.description, robots: { index: true, follow: true }, alternates: { canonical: "/travail" } };
}

export const dynamic = "force-dynamic";

export default async function TravailPage() {
  const lang = await getLang();
  const rtl = dirOf(lang) === "rtl";
  const t = TXT[lang];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Trois étapes : CV, offres, dossier",
    numberOfItems: t.cards.length,
    itemListElement: t.cards.map((carte, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: carte.titre,
      description: carte.fait,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="travail" lang={lang} />
      <main className="ztr-page">
        <header className="ztr-head">
          <p className="ztr-eyebrow">{t.eyebrow}</p>
          <h1>{t.h1}</h1>
          <p className="ztr-lead">{t.lead}</p>
        </header>

        <section className="ztr-steps" aria-label={t.h2}>
          {t.cards.map((carte) => (
            <article className="ztr-step" key={carte.n}>
              <div className="ztr-step-head">
                <span className="ztr-step-n">{carte.n}</span>
                <h2>{carte.titre}</h2>
              </div>
              <p>
                <b>Ce qu&apos;il fait :</b> {carte.fait}
              </p>
              <p className="ztr-step-no">
                <b>Ce qu&apos;il ne fait pas :</b> {carte.pas}
              </p>
            </article>
          ))}
        </section>

        <h2 className="ztr-panel-title">{t.h2}</h2>
        <Panneau lang={lang} />

        <section className="ztr-foot">
          <h2>{t.h3}</h2>
          <p>{t.p1}</p>
          <p>{t.p2}</p>
          <p>
            {t.voir} · <a href="/bureau">le bureau</a> · <a href="/echelle">l&apos;échelle</a> ·{" "}
            <a href="/atelier">l&apos;atelier</a> · <a href="/diagnostic">le diagnostic</a>
          </p>
        </section>
      </main>
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
