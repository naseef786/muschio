export function maintenancePage(pathname: string): string {
  const arabic = /^\/ar(?:\/|$)/.test(pathname);
  const title = arabic ? "نعمل على تحديث المتجر" : "We're updating the shop";
  const message = arabic
    ? "المتجر غير متاح مؤقتًا. يُرجى العودة قريبًا."
    : "The shop is temporarily unavailable. Please check back soon.";
  const label = arabic ? "تحديث المتجر" : "Shop update";
  const contact = arabic ? "تواصل معنا" : "Contact us";
  const arrow = arabic ? "←" : "→";

  return `<!doctype html>
<html lang="${arabic ? "ar" : "en"}" dir="${arabic ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#f7f3ec">
  <title>${title} | Muschio</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; min-width: 320px; min-height: 100vh; min-height: 100svh; background: #f7f3ec; color: #24211d; font-family: Arial, Helvetica, sans-serif; }
    .page { min-height: 100vh; min-height: 100svh; display: flex; flex-direction: column; }
    .site-header { width: min(100% - 48px, 1160px); min-height: 104px; margin-inline: auto; display: flex; align-items: center; }
    .logo { display: block; width: 160px; height: auto; }
    main { width: min(100% - 48px, 1160px); margin: auto; padding-block: 24px 48px; }
    .panel { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); min-height: 540px; overflow: hidden; border: 1px solid #e6ded2; border-radius: 20px; background: #fffdfa; box-shadow: 0 24px 70px rgba(57, 40, 23, .07); }
    .content { padding: clamp(40px, 6vw, 88px); display: flex; flex-direction: column; justify-content: center; align-items: flex-start; }
    .eyebrow { display: inline-flex; align-items: center; gap: 10px; margin: 0 0 30px; color: #665442; font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    .eyebrow::before { content: ""; width: 7px; height: 7px; flex: none; border-radius: 50%; background: #a87948; }
    h1 { max-width: 560px; margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: clamp(40px, 4.3vw, 64px); font-weight: 400; letter-spacing: -.045em; line-height: 1.09; }
    .message { max-width: 440px; margin: 24px 0 0; color: #625e57; font-size: 18px; line-height: 1.65; }
    .contact { display: inline-flex; align-items: center; justify-content: center; gap: 24px; min-height: 52px; margin-top: 38px; padding: 12px 22px; border-radius: 6px; background: #24211d; color: #fffdfa; font-size: 16px; font-weight: 600; line-height: 1.4; text-decoration: none; transition: background .2s ease, transform .2s ease; }
    .contact:hover { background: #55402d; transform: translateY(-2px); }
    .contact:focus-visible { outline: 3px solid #a87948; outline-offset: 4px; }
    .arrow { font-size: 22px; font-weight: 400; line-height: 1; }
    .art { min-height: 100%; overflow: hidden; background: #d9c9b2; }
    .art img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: right center; }
    html[dir="rtl"] body { font-family: Tahoma, Arial, sans-serif; }
    html[dir="rtl"] h1 { font-family: Tahoma, Arial, sans-serif; font-weight: 400; letter-spacing: 0; line-height: 1.4; }
    @media (max-width: 760px) {
      .site-header { width: min(100% - 40px, 520px); min-height: 88px; }
      .logo { width: 146px; }
      main { width: min(100% - 32px, 520px); padding-block: 4px 32px; }
      .panel { grid-template-columns: 1fr; min-height: 0; border-radius: 16px; }
      .content { padding: clamp(28px, 7vw, 44px); }
      .eyebrow { margin-bottom: 24px; }
      h1 { font-size: clamp(38px, 9vw, 52px); }
      .message { margin-top: 20px; font-size: 16px; }
      .contact { margin-top: 30px; }
      .art { height: 230px; min-height: 0; }
      .art img { width: 200%; max-width: none; object-position: right 20%; transform: translateX(-50%); }
      html[dir="rtl"] .art img { transform: none; }
    }
    @media (max-width: 390px) { .art { height: 180px; } }
    @media (prefers-reduced-motion: reduce) { .contact { transition: none; } .contact:hover { transform: none; } }
  </style>
</head>
<body>
  <div class="page">
    <header class="site-header"><img class="logo" src="/brand/muschio-wordmark.png" alt="Muschio" width="2173" height="724"></header>
    <main>
      <div class="panel">
        <section class="content" aria-labelledby="maintenance-title">
          <p class="eyebrow">${label}</p>
          <h1 id="maintenance-title">${title}</h1>
          <p class="message">${message}</p>
          <a class="contact" href="mailto:farzeen@muschio.ae">${contact}<span class="arrow" aria-hidden="true">${arrow}</span></a>
        </section>
        <div class="art" aria-hidden="true"><img src="/brand/muschio-about-social.jpg" alt="" width="1200" height="630"></div>
      </div>
    </main>
  </div>
</body>
</html>`;
}
