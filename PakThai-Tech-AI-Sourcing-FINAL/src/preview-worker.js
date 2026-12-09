import { publicBrandPage } from "./public-brand.js";
import { socialPlatformPage } from "./social-platform-public.js";
import { termsOfUsePage } from "./terms-of-use.js";
import { privacyPolicyPage } from "./privacy-policy.js";

const HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; font-src 'self' data: https:"
};
const LIVE = "https://pakthai-ai-sourcing.pakthaitech.workers.dev";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/mission")) {
      return new Response(publicBrandPage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120", ...HEADERS } });
    }
    if (request.method === "GET" && url.pathname === "/terms-of-use") {
      return new Response(termsOfUsePage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", ...HEADERS } });
    }
    if (request.method === "GET" && url.pathname === "/privacy-policy") {
      return new Response(privacyPolicyPage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", ...HEADERS } });
    }    if (request.method === "GET" && url.pathname === "/saas") {
      return new Response(socialPlatformPage(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120", ...HEADERS } });
    }
    if (request.method === "GET" && url.pathname === "/api/catalog") {
      try {
        const rows = await env.DB.prepare("SELECT id,handle,title,category,price_pkr,available,image_url FROM products WHERE title IS NOT NULL AND TRIM(title) <> '' ORDER BY available DESC,title COLLATE NOCASE ASC LIMIT 500").all();
        return Response.json({ ok: true, products: (rows.results || []).map(p => ({ id:p.id, handle:String(p.handle || ""), title:String(p.title || "Product"), category:String(p.category || "Other"), price_pkr:Number(p.price_pkr) || 0, available:Number(p.available) === 1, image_url:p.image_url ? String(p.image_url) : "" })) }, { headers: { "cache-control": "public, max-age=120", ...HEADERS } });
      } catch (_) {
        return Response.json({ ok:false, error:"Catalog temporarily unavailable" }, { status:503, headers:HEADERS });
      }
    }
    // Keep the live Store untouched; private sourcing and customer request functions stay on the existing app.
    if (request.method === "GET" && ["/owner","/customer-request"].includes(url.pathname)) {
      return Response.redirect(LIVE + url.pathname + url.search, 302);
    }
    return new Response("Not found", { status:404, headers:HEADERS });
  }
};
