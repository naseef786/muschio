// Read-only audit: node scripts/audit-seo.mjs https://www.muschio.ae
const origin = new URL(process.argv[2] || "https://www.muschio.ae").origin;
const headers = { "User-Agent": "Muschio-SEO-Audit/1.0" };
const sitemap = await fetch(`${origin}/sitemap.xml`, { headers, signal: AbortSignal.timeout(30000) });
if (!sitemap.ok) throw new Error(`Sitemap returned ${sitemap.status}`);
const xml = await sitemap.text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replaceAll("&amp;", "&"));
const unique = [...new Set(urls)];
const issues = [];
const titles = new Map();
let next = 0;
let checked = 0;
function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1];
}
async function worker() {
  while (next < unique.length) {
    const url = unique[next++];
    if (new URL(url).origin !== origin) { issues.push({ url, issue: "Sitemap host differs from audited host" }); continue; }
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) || [];
      const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
      const description = tags.find((t) => attribute(t, "name")?.toLowerCase() === "description");
      const robots = tags.find((t) => attribute(t, "name")?.toLowerCase() === "robots");
      const canonicals = tags.filter((t) => attribute(t, "rel") === "canonical");
      const problems = [];
      if (response.status !== 200) problems.push(`HTTP ${response.status}`);
      if (response.url !== url) problems.push(`Redirect to ${response.url}`);
      if (!title?.trim()) problems.push("Missing title");
      if (/muschio\s*\|\s*muschio/i.test(title || "")) problems.push("Repeated brand in title");
      if (!attribute(description || "", "content")?.trim()) problems.push("Missing description");
      if (/noindex/i.test(attribute(robots || "", "content") || "")) problems.push("Sitemap page is noindex");
      if (canonicals.length !== 1 || attribute(canonicals[0] || "", "href") !== url) problems.push("Canonical differs or is missing/duplicated");
      if ((html.match(/<h1\b/gi) || []).length !== 1) problems.push("Expected one main heading");
      if (/\/(?:en|ar)\/discover\/sets$/.test(new URL(url).pathname) &&
          /Loading available sample sets|جاري تحميل مجموعات العينات/.test(html)) {
        problems.push("Discovery set content is missing from initial HTML");
      }
      if (title) { const list = titles.get(title) || []; list.push(url); titles.set(title, list); }
      if (problems.length) issues.push({ url, problems });
    } catch (error) { issues.push({ url, problems: [error.message] }); }
    checked++;
    if (checked % 100 === 0) console.error(`Checked ${checked}/${unique.length}`);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
const duplicateTitles = [...titles.entries()].filter(([, pages]) => pages.length > 1).map(([title, pages]) => ({ title, pages }));
console.log(JSON.stringify({ origin, checked, duplicateSitemapUrls: urls.length - unique.length, issues, duplicateTitles }, null, 2));
