import Image from "next/image";
import { ArrowRight, Compass, Droplets, BookOpen } from "lucide-react";
import { Link } from "../../../navigation";
import { EditorialReveal } from "../../../components/editorial-reveal";
import styles from "../../../components/editorial-pages.module.css";
import { customerCopy } from "../../../lib/customer-copy";

import { buildLocalizedMetadata, type StorefrontLocale } from "../../../lib/page-metadata";
import { generateBreadcrumbJsonLd, safeJsonLd } from "../../../lib/seo";

export async function generateMetadata(
  props: {
    params: Promise<{ locale: StorefrontLocale }>;
  }
) {
  const params = await props.params;

  const {
    locale
  } = params;

  const ar = locale === "ar";
  const title = ar
    ? "تعرّف على موسكيو"
    : "Meet Muschio";
  const description = ar
    ? "اكتشف عطور النيش وعطور المصممين واعثر على العطر الذي يشبهك."
    : "Explore niche and designer fragrances and find a scent that feels like you.";
  return buildLocalizedMetadata({
    locale,
    path: "/about",
    title,
    description,
    image: {
      url: "/brand/muschio-about-social.jpg",
      width: 1200,
      height: 630,
      alt: ar
        ? "شعار موسكيو بجانب زجاجتي عطر على حجر فاتح"
        : "Muschio wordmark beside two perfume bottles on light stone",
    },
  });
}

export default async function AboutPage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = await props.params;

  const {
    locale
  } = params;

  const c = (en: string, ar: string) => customerCopy(en, ar, locale === "ar");
  const principles = [
    {
      title: c("Character comes first", "الشخصية أولاً"),
      text: c(
        "From a familiar signature to an unexpected composition, we bring together fragrances with a point of view. Explore each house through its individual style.",
        "من توقيع مألوف إلى تركيبة غير متوقعة، نجمع عطوراً تحمل طابعاً مميزاً. اكتشف كل دار من خلال أسلوبها الخاص.",
      ),
    },
    {
      title: c("Details make the difference", "التفاصيل تصنع الفرق"),
      text: c(
        "Notes, concentration, and size should be easy to understand. Our product pages put these details together so you can choose with more context.",
        "النوتات والتركيز والحجم تفاصيل تستحق الوضوح. تجمعها صفحات منتجاتنا لتساعدك على الاختيار بمعرفة أكبر.",
      ),
    },
    {
      title: c("Discovery is personal", "الاكتشاف تجربة شخصية"),
      text: c(
        "Your preferences, your occasion, your pace. Browse by house, explore ingredients, or ask for guidance when you would like a second opinion.",
        "ذوقك ومناسبتك ووقتك. تصفح حسب الدار، واستكشف المكونات، أو اطلب المشورة عندما ترغب في رأي يساعدك.",
      ),
    },
  ];
  const paths = [
    {
      icon: Compass,
      title: c("Browse brands", "تصفّح العلامات"),
      text: c(
        "Find a brand you already love or discover one you haven’t tried yet.",
        "اعثر على علامة تحبها أو اكتشف علامة لم تجرّبها من قبل.",
      ),
      href: "/brands",
    },
    {
      icon: Droplets,
      title: c("Explore scent notes", "استكشف نوتات العطور"),
      text: c(
        "Drawn to woods, florals, or something brighter? Let the ingredients you love guide your next discovery.",
        "هل تميل إلى الأخشاب أم الأزهار أم الروائح المنعشة؟ دع المكونات التي تحبها تقود اكتشافك القادم.",
      ),
      href: "/notes",
    },
    {
      icon: BookOpen,
      title: c("Try sample sets", "جرّب مجموعات العينات"),
      text: c(
        "Wear a few samples at your own pace before choosing a full bottle.",
        "استكشف مجموعات العينات وتعرّف على العطر بطريقتك قبل اختيار الزجاجة الكاملة.",
      ),
      href: "/discover/sets",
    },
  ];
  const breadcrumbJsonLd = generateBreadcrumbJsonLd([
    { name: c("Home", "الرئيسية"), url: `/${locale}` },
    { name: c("About Muschio", "عن موسكيو"), url: `/${locale}/about` },
  ]);
  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <div className={styles.container}>
        <nav
          aria-label={c("Breadcrumb", "مسار التصفح")}
          className={styles.crumb}
        >
          <Link href="/">{c("Home", "الرئيسية")}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{c("About Muschio", "عن موسكيو")}</span>
        </nav>
        <EditorialReveal>
          <section className={styles.hero} aria-labelledby="about-title">
            <div>
              <span className={styles.eyebrow}>
                {c("The world of Muschio", "عالم موسكيو")}
              </span>
              <h1 id="about-title" className={styles.title}>
                {c("A scent.", "عطر.")}
                <br />
                {c("A feeling.", "إحساس.")}
                <em>{c("Entirely yours.", "يشبهك تماماً.")}</em>
              </h1>
              <p className={styles.intro}>
                {c(
                  "Muschio brings niche and designer fragrances together in one shop. Explore by brand, start with a note you love, or try samples before choosing a full bottle.",
                  "تجمع موسكيو عطور النيش وعطور المصممين في متجر واحد. تصفّح حسب العلامة، أو ابدأ بنوتة تحبها، أو جرّب العينات قبل اختيار زجاجة كاملة.",
                )}
              </p>
              <div className={styles.actions}>
                <Link href="/shop" className={styles.button}>
                  {c("Shop fragrances", "تسوّق العطور")}
                  <ArrowRight
                    size={17}
                    className={styles.arrow}
                    aria-hidden="true"
                  />
                </Link>
                <Link href="/discover/ai" className={styles.textLink}>
                  {c("Bespoke Discovery", "اعثر على عطرك")}
                </Link>
              </div>
            </div>
            <div className={styles.visual}>
              <Image
                src="https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1200&q=85"
                alt={c(
                  "A study of fragrance bottles and warm light",
                  "زجاجات عطر في إضاءة دافئة",
                )}
                fill
                priority
                sizes="(max-width: 640px) 100vw, 50vw"
              />
              <div className={styles.visualCaption}>
                <span>
                  {c(
                    "Muschio · Haute parfumerie",
                    "موسكيو · عالم العطور الراقية",
                  )}
                </span>
                <p>
                  {c(
                    "A considered collection. An individual expression.",
                    "مجموعة مختارة. تعبير خاص بك.",
                  )}
                </p>
              </div>
            </div>
          </section>
        </EditorialReveal>
        <section
          id="our-approach"
          className={`${styles.section} scroll-mt-40`}
          aria-labelledby="approach-title"
        >
          <EditorialReveal>
            <div className={styles.story}>
              <div>
                <span className={styles.eyebrow}>
                  {c("Our perspective", "رؤيتنا")}
                </span>
                <h2 id="approach-title" className={styles.heading}>
                  {c("More than a finishing touch.", "أكثر من لمسة أخيرة.")}
                </h2>
              </div>
              <div>
                <p className={styles.body}>
                  {c(
                    "A fragrance can mark an occasion, recall a place, or become part of an everyday ritual. In the Emirates, it is also a language of welcome and an expression of identity.",
                    "قد يرافق العطر مناسبة، أو يستحضر مكاناً، أو يصبح جزءاً من طقوسك اليومية. وفي الإمارات، هو أيضاً لغة ترحيب وتعبير عن الهوية.",
                  )}
                </p>
                <p className={styles.body}>
                  {c(
                    "We bring that curiosity to the way you can explore Muschio. If you love the smell of Taif rose or frankincense, you can look up that note and see which fragrances in our collection use it.",
                    "تنعكس هذه الروح في طريقة استكشافك لمجموعة موسكيو. إذا كنت تحب رائحة الورد الطائفي أو اللبان، يمكنك البحث عن تلك النوتة ومعرفة العطور التي تحتوي عليها في مجموعتنا.",
                  )}
                </p>
              </div>
            </div>
            <div className={styles.principles}>
              {principles.map((item, index) => (
                <article key={item.title} className={styles.principle}>
                  <span className={styles.number} aria-hidden="true">
                    0{index + 1}
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </EditorialReveal>
        </section>
      </div>
      <section
        className={`${styles.section} ${styles.journey}`}
        aria-labelledby="discovery-title"
      >
        <div className={styles.container}>
          <EditorialReveal>
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.eyebrow}>
                  {c("Find your starting point", "اختر نقطة البداية")}
                </span>
                <h2 id="discovery-title" className={styles.heading}>
                  {c(
                    "There is no single way to discover.",
                    "للاكتشاف أكثر من طريق.",
                  )}
                </h2>
              </div>
              <p className={styles.body}>
                {c(
                  "Begin with what draws you in. Let your curiosity do the rest.",
                  "ابدأ بما يجذبك، ودع فضولك يقود بقية الرحلة.",
                )}
              </p>
            </div>
            <div className={styles.discoveryGrid}>
              {paths.map(({ icon: Icon, ...path }) => (
                <Link
                  key={path.href}
                  href={path.href}
                  className={styles.discoveryCard}
                >
                  <Icon size={27} strokeWidth={1.3} aria-hidden="true" />
                  <h3>{path.title}</h3>
                  <p>{path.text}</p>
                  <span className={styles.cardAction}>
                    <ArrowRight
                      size={17}
                      className={styles.arrow}
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              ))}
            </div>
          </EditorialReveal>
        </div>
      </section>
      <div className={styles.container}>
        <EditorialReveal>
          <section
            className={styles.invitation}
            aria-labelledby="about-contact-title"
          >
            <div>
              <span className={styles.eyebrow}>
                {c("A little guidance", "قليل من الإرشاد")}
              </span>
              <h2 id="about-contact-title" className={styles.heading}>
                {c(
                  "Let’s find your next favourite.",
                  "لنكتشف عطرك المفضل القادم.",
                )}
              </h2>
              <p>
                {c(
                  "Tell us what you enjoy, what you are looking for, or who you are choosing for. Start a conversation with our team.",
                  "أخبرنا بما تحب، وما تبحث عنه، أو لمن تختار العطر. ابدأ حواراً مع فريقنا.",
                )}
              </p>
            </div>
            <Link href="/contact" className={styles.button}>
              {c("Talk to us", "تحدث معنا")}
              <ArrowRight
                size={17}
                className={styles.arrow}
                aria-hidden="true"
              />
            </Link>
          </section>
        </EditorialReveal>
      </div>
    </div>
  );
}
