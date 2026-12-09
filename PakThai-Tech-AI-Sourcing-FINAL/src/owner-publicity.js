import { getSession } from './auth-session.js';

export const OWNER_PUBLICITY_CHANNELS = Object.freeze([
  { key: 'facebook', label: 'Facebook', format: 'Educational post / carousel' },
  { key: 'instagram', label: 'Instagram', format: 'Carousel / Reel' },
  { key: 'tiktok', label: 'TikTok', format: 'Vertical 20–30 second video' },
  { key: 'youtube', label: 'YouTube', format: 'Shorts / walkthrough' }
]);

const DESTINATION = 'https://pakthai-ai-sourcing.pakthaitech.workers.dev/';

export function buildOwnerPublicityPosts() {
  const core = 'PakThai Tech is building an AI-assisted sourcing workspace to organize buyer and supplier discovery and help review research signals. AI supports research workflows; important business decisions remain under human review. Public prospects are not automatically verified buyers or suppliers, and no sourcing outcome is guaranteed.';
  const tags = '#PakThaiTech #AISourcing #Sourcing #SupplyChain #BusinessTechnology';
  return [
    { platform: 'facebook', content_type: 'TEXT', caption: `Smarter sourcing starts with better research.\n\n${core}\n\nExplore PakThai AI Sourcing: ${DESTINATION}\n\n${tags}`, media_status: 'needs_brand_visual', video_script: '' },
    { platform: 'instagram', content_type: 'CAROUSEL', caption: `Smarter sourcing. Clearer research. Better control.\n\n${core}\n\nFollow PakThai Tech as we build: ${DESTINATION}\n\n${tags}`, media_status: 'needs_brand_carousel', video_script: '' },
    { platform: 'tiktok', content_type: 'VIDEO', caption: `A more organized approach to sourcing research. Follow PakThai Tech as we build our AI-assisted sourcing workspace. ${tags}`, media_status: 'needs_vertical_video', video_script: '0–3s: “Sourcing research, organized.” 3–10s: Show the real owner dashboard with all personal and supplier contact data hidden. 10–20s: Show buyer/supplier discovery and research review using anonymized or demo data only. 20–27s: “AI-assisted. Owner-controlled.” 27–30s: PakThai Tech logo and follow CTA.' },
    { platform: 'youtube', content_type: 'VIDEO', caption: 'PakThai Tech AI Sourcing | AI-Assisted Buyer & Supplier Discovery', media_status: 'needs_short_video', video_script: 'Create a 30–45 second walkthrough using the actual PakThai AI Sourcing interface. Explain that the workspace helps organize buyer and supplier discovery and review research signals. Clearly state that public prospects are not verified buyers/suppliers and important business decisions remain under human review. Hide names, emails, phone numbers, addresses, account IDs and private lead records. End with: “Follow PakThai Tech for the build.”' }
  ].map(post => ({ ...post, destination_url: DESTINATION, status: 'draft' }));
}

async function ensureTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS owner_publicity_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_key TEXT NOT NULL,
    platform TEXT NOT NULL,
    content_type TEXT NOT NULL,
    caption TEXT NOT NULL,
    video_script TEXT NOT NULL DEFAULT '',
    media_status TEXT NOT NULL,
    destination_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    provider_post_id TEXT,
    permalink TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_key, platform)
  )`).run();
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

export async function handleOwnerPublicityPage(request, env) {
  if (new URL(request.url).pathname !== '/owner-publicity') return null;
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return new Response('Owner login required.', { status: 401 });
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PakThai AI Publicity</title><style>body{margin:0;padding:24px;background:#101722;color:#edf2f7;font:15px/1.55 system-ui}main{max-width:1000px;margin:auto}.panel,.item{background:#1a2635;border:1px solid #314156;border-radius:14px;padding:16px;margin:12px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}.muted{color:#aab6c5}button{background:#77d3b2;color:#10221d;border:0;border-radius:9px;padding:11px 15px;font-weight:700;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}a{color:#9de3c2}</style></head><body><main><h1>PakThai AI — Owner Publicity</h1><p class="muted">Four channels · AI Sourcing brand only · organic/free campaign</p><section class="panel"><p>Paid spend is disabled. This workspace prepares brand-specific content. Direct publishing remains locked until each platform's official OAuth/API connection is configured and verified.</p><button id="generate">Generate campaign drafts</button> <button id="refresh">Refresh</button><p id="status" class="muted">Loading…</p></section><div id="posts" class="grid"></div><p><a href="/social-publishing">Product social drafts</a> · <a href="/ai-advertising">Advertising planner</a></p></main><script>const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));async function refresh(){const r=await fetch('/api/owner-publicity/posts',{cache:'no-store'});const j=await r.json();document.getElementById('status').textContent=j.note||('Saved drafts: '+(j.posts||[]).length);document.getElementById('posts').innerHTML=(j.posts||[]).map(p=>'<article class="item"><b>'+esc(p.platform)+' · '+esc(p.content_type)+'</b><p class="muted">Status: '+esc(p.status)+' · Media: '+esc(p.media_status)+'</p><pre>'+esc(p.caption)+'</pre>'+(p.video_script?'<details><summary>Video brief / script</summary><pre>'+esc(p.video_script)+'</pre></details>':'')+'<a href="'+esc(p.destination_url)+'" target="_blank" rel="noopener">AI Sourcing destination</a></article>').join('')||'<p class="muted">No brand campaign drafts yet.</p>'}document.getElementById('refresh').onclick=refresh;document.getElementById('generate').onclick=async()=>{const r=await fetch('/api/owner-publicity/generate',{method:'POST'});const j=await r.json();document.getElementById('status').textContent=j.ok?'Prepared '+j.created+' owner publicity drafts. No posts were published.':(j.error||'Generation failed');await refresh()};refresh().catch(e=>document.getElementById('status').textContent=e.message)</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'" } });
}

export async function handleOwnerPublicityRequest(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/owner-publicity/')) return null;
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return json({ ok: false, error: 'Owner login required.' }, 401);
  if (!env.DB) return json({ ok: false, error: 'Database unavailable.' }, 503);
  await ensureTable(env.DB);
  if (path === '/api/owner-publicity/posts' && request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT id,campaign_key,platform,content_type,caption,video_script,media_status,destination_url,status,permalink,created_at FROM owner_publicity_posts ORDER BY id').all();
    return json({ ok: true, posts: rows.results || [], note: 'Owner publicity drafts only. No paid spend or provider publishing is enabled.' });
  }
  if (path === '/api/owner-publicity/generate' && request.method === 'POST') {
    const campaignKey = 'pakthai-ai-introduction-2026-11';
    const posts = buildOwnerPublicityPosts();
    await env.DB.batch(posts.map(p => env.DB.prepare(`INSERT INTO owner_publicity_posts(campaign_key,platform,content_type,caption,video_script,media_status,destination_url,status)
      VALUES(?,?,?,?,?,?,?,'draft')
      ON CONFLICT(campaign_key,platform) DO UPDATE SET content_type=excluded.content_type,caption=excluded.caption,video_script=excluded.video_script,media_status=excluded.media_status,destination_url=excluded.destination_url,updated_at=CURRENT_TIMESTAMP`)
      .bind(campaignKey,p.platform,p.content_type,p.caption,p.video_script,p.media_status,p.destination_url)));
    return json({ ok: true, created: posts.length, published: 0, spend_enabled: false, note: 'Four owner brand drafts saved. Official publishing connections and media assets are still required.' });
  }
  if (path.startsWith('/api/owner-publicity/') && request.method !== 'GET') return json({ ok: false, error: 'Direct publishing is not enabled until official platform connections and media readiness are verified.' }, 409);
  return json({ ok: false, error: 'Not found.' }, 404);
}
