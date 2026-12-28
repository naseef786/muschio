type Story = {
  country: { en: string; ar: string };
  en: string;
  ar: string;
  source: string;
};

const brandStories: Partial<Record<string, Story>> = {
  "acqua-di-parma": {
    country: { en: "Italy", ar: "إيطاليا" },
    en: "The Italian house traces its beginnings to Colonia, the fragrance Carlo Magnani created in 1916.",
    ar: "تعود بدايات الدار الإيطالية إلى عطر كولونيا الذي ابتكره كارلو مانياني عام 1916.",
    source: "https://www.lvmh.com/en/our-maisons/perfumes-cosmetics/acqua-di-parma",
  },
  amouage: {
    country: { en: "Oman", ar: "عُمان" },
    en: "Founded in Oman in 1983, Amouage draws on the region’s perfumery traditions and works with perfumers from around the world.",
    ar: "تأسست أمواج في عُمان عام 1983، وتستلهم تقاليد صناعة العطور في المنطقة وتتعاون مع عطّارين من أنحاء العالم.",
    source: "https://amouage.com/en-uk/pages/our-story",
  },
  byredo: {
    country: { en: "Sweden", ar: "السويد" },
    en: "Ben Gorham founded Byredo in Stockholm in 2006. The house takes inspiration from memories and cultural references.",
    ar: "أسس بن غورهام بايريدو في ستوكهولم عام 2006. وتستلهم الدار عطورها من الذكريات والثقافات المختلفة.",
    source: "https://www.byredo.com/sg_en/about",
  },
  chanel: {
    country: { en: "France", ar: "فرنسا" },
    en: "Gabrielle Chanel and perfumer Ernest Beaux created Chanel N°5, which the house launched in 1921.",
    ar: "ابتكرت غابرييل شانيل والعطّار إرنست بو عطر شانيل رقم 5، وأطلقته الدار عام 1921.",
    source: "https://www.chanel.com/gb/about-chanel/the-house-of-chanel/1920/",
  },
  dior: {
    country: { en: "France", ar: "فرنسا" },
    en: "Christian Dior created the house’s first fragrance, Miss Dior, in 1947. His sister Catherine inspired its name.",
    ar: "ابتكر كريستيان ديور أول عطر للدار، ميس ديور، عام 1947. واستوحى اسمه من شقيقته كاثرين.",
    source: "https://www.lvmh.com/en/news-lvmh/six-iconic-fragrances-of-lvmh-group",
  },
  diptyque: {
    country: { en: "France", ar: "فرنسا" },
    en: "Diptyque began as a shop on Boulevard Saint-Germain in Paris, where its three founders brought together art, design and fragrance.",
    ar: "بدأت ديبتيك متجراً في جادة سان جيرمان بباريس، حيث جمع مؤسسوها الثلاثة بين الفن والتصميم والعطور.",
    source: "https://diptyqueparis.com/en-fr/pages/the-story-of-diptyque",
  },
  "maison-crivelli": {
    country: { en: "France", ar: "فرنسا" },
    en: "Thibaud Crivelli founded this Paris perfume house in 2018. Its scents are inspired by unexpected encounters with fragrance ingredients.",
    ar: "أسس تيبو كريفيلي هذه الدار في باريس عام 2018. وتستلهم عطورها من لقاءات غير متوقعة مع مكوّنات عطرية.",
    source: "https://www.fragrancefoundation.fr/2026/06/thibaud-crivelli-un-parfum-dauthenticite/",
  },
  "maison-francis-kurkdjian": {
    country: { en: "France", ar: "فرنسا" },
    en: "Perfumer Francis Kurkdjian and Marc Chaya founded the house in 2009 with a contemporary take on French perfumery.",
    ar: "أسس العطّار فرانسيس كوركدجيان ومارك شايع الدار عام 2009، وقدّما رؤية معاصرة لصناعة العطور الفرنسية.",
    source: "https://www.franciskurkdjian.com/eu-en/the-maison/PDTM00.html",
  },
  xerjoff: {
    country: { en: "Italy", ar: "إيطاليا" },
    en: "Sergio Momo and Dominique Salvo founded Xerjoff in Turin in 2007. The house later revived the Italian perfume label Casamorati.",
    ar: "أسس سيرجيو مومو ودومينيك سالفو زيرجوف في تورينو عام 2007. وأعادت الدار لاحقاً إحياء علامة العطور الإيطالية كازاموراتي.",
    source: "https://www.xerjoff.com/en-br/blogs/our-world/the-story-of-xerjoff",
  },
};

export function getBrandStory(slug: string) {
  return Object.hasOwn(brandStories, slug) ? brandStories[slug] : undefined;
}
