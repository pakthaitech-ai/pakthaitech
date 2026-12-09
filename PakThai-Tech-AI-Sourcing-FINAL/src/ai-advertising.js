import { getSession } from './auth-session.js';

export const AD_PLATFORMS = Object.freeze([
  { key: 'facebook', label: 'Facebook Ads', provider: 'Meta Marketing API', account_group: 'Meta' },
  { key: 'instagram', label: 'Instagram Ads', provider: 'Meta Marketing API', account_group: 'Meta' },
  { key: 'tiktok', label: 'TikTok Ads', provider: 'TikTok Marketing API', account_group: 'TikTok' },
  { key: 'youtube', label: 'YouTube Ads', provider: 'Google Ads API', account_group: 'Google' }
]);

const STORE = 'https://pakthai-tech-store.pages.dev/';

function clean(value, max = 500) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function listingUrl(product) {
  const handle = clean(product.handle, 180);
  return handle ? STORE + 'products/' + encodeURIComponent(handle) : STORE;
}

export function buildAdCampaignDraft(product, platform) {
  const title = clean(product.title, 160);
  const category = clean(product.category, 80);
  const description = clean(product.description, 220);
  const url = listingUrl(product);
  const facts = [category ? 'Category: ' + category : '', description ? 'Catalog description: ' + description : ''].filter(Boolean).join('. ');
  const copy = 'Explore ' + title + ' at PakThai Tech. ' + (facts ? facts + '. ' : '') +
    'Visit the product listing to check current details, availability, condition and final price before ordering.';
  const platformLabel = AD_PLATFORMS.find(x => x.key === platform)?.label || platform;
  return {
    platform,
    campaign_name: 'PakThai | ' + platformLabel + ' | ' + title.slice(0, 70),
    objective: 'sales',
    destination_url: url,
    primary_text: copy,
    headline: title.slice(0, 80),
    creative_brief: platform === 'youtube'
      ? 'Create a short product demonstration video. Use only verified catalogue facts; show the product and direct viewers to the listing.'
      : platform === 'tiktok'
        ? 'Create a vertical 9:16 product spotlight video with a clear opening hook, product visuals and store call-to-action. No unverified claims.'
        : 'Create a clean product-led image or carousel using the verified catalogue image. Include the product name and store call-to-action; do not invent discounts or specifications.',
    media_url: /^https:\/\//i.test(String(product.image_url || '')) ? String(product.image_url) : '',
    media_status: platform === 'tiktok' || platform === 'youtube' ? 'needs_video_asset' : (/^https:\/\//i.test(String(product.image_url || '')) ? 'image_ready' : 'needs_image_asset'),
    daily_budget_pkr: null,
    lifetime_budget_pkr: null,
    status: 'draft'
  };
}

async function ensureAdTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS owner_ad_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      campaign_name TEXT NOT NULL,
      objective TEXT NOT NULL DEFAULT 'sales',
      primary_text TEXT NOT NULL,
      headline TEXT NOT NULL,
      destination_url TEXT NOT NULL,
      creative_brief TEXT NOT NULL,
      media_url TEXT,
      media_status TEXT NOT NULL DEFAULT 'needs_asset',
      daily_budget_pkr REAL,
      lifetime_budget_pkr REAL,
      start_date TEXT,
      end_date TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      owner_approved_at TEXT,
      provider_campaign_id TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(platform, product_id, status)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS owner_ad_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`)
  ]);
  await db.prepare("INSERT OR IGNORE INTO owner_ad_settings(setting_key,setting_value) VALUES('spend_enabled','false')").run();
  await db.prepare("INSERT OR IGNORE INTO owner_ad_settings(setting_key,setting_value) VALUES('owner_launch_approval_required','true')").run();
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

export async function handleAIAdvertisingPage(request, env) {
  if (new URL(request.url).pathname !== '/ai-advertising') return null;
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return new Response('Owner login required.', { status: 401 });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PakThai AI Advertising</title><style>
  :root{color-scheme:dark}body{font:15px/1.55 system-ui,Arial;background:#101722;color:#edf2f7;margin:0;padding:24px}main{max-width:1100px;margin:auto}h1{margin:0 0 5px}.muted,.small{color:#aab6c5}.panel{background:#1a2635;border:1px solid #314156;border-radius:14px;padding:17px;margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}.item{background:#111c29;border:1px solid #34465d;border-radius:10px;padding:13px;overflow-wrap:anywhere}.warn{color:#ffd28b}.ok{color:#9de3c2}button,a{display:inline-block;border:0;border-radius:9px;padding:10px 14px;font-weight:700;cursor:pointer;text-decoration:none}button{background:#77d3b2;color:#10221d}a{background:#34465d;color:#fff;margin-left:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin-bottom:0}.small{font-size:13px}
  </style></head><body><main><h1>PakThai AI Advertising Engine</h1><p class="muted">Owner-only · Store catalogue campaigns · Facebook · Instagram · TikTok · YouTube</p>
  <section class="panel"><h2>Spend protection</h2><p class="warn">Planning mode only. No ad account is connected to this Worker yet. No campaign can go live and no money can be spent from this screen.</p><p class="small">Each campaign starts as a draft with no budget. Provider OAuth/API access, verified ad account ownership, payment setup, media readiness and your explicit budget + launch approval are required before launch.</p><div id="status" class="small">Loading…</div><div id="platforms" class="grid"></div><p><button id="generate">Build my campaign drafts from the Store</button><button id="refresh" style="background:#34465d;color:#fff;margin-left:8px">Refresh</button><a href="/social-publishing">Organic Social</a><a href="/">Back to Engine</a></p></section>
  <h2>Campaign drafts</h2><div id="campaigns" class="grid"></div></main><script>
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function refresh(){const s=await fetch('/api/ai-advertising/status',{cache:'no-store'});const j=await s.json();document.getElementById('status').textContent='Mode: '+j.mode+' · Spend enabled: '+j.spend_enabled+' · Launch approval required: '+j.owner_approval_required;document.getElementById('platforms').innerHTML=(j.platforms||[]).map(p=>'<div class="item"><b>'+esc(p.label)+'</b><div class="small">API: '+esc(p.provider)+'</div><div class="small">Connection: '+esc(p.connection_status)+'</div><div class="small">Launch ready: No</div></div>').join('');const r=await fetch('/api/ai-advertising/campaigns',{cache:'no-store'});const d=await r.json();document.getElementById('campaigns').innerHTML=(d.campaigns||[]).map(c=>'<article class="item"><b>'+esc(c.campaign_name)+'</b><div class="small">'+esc(c.platform)+' · '+esc(c.objective)+' · '+esc(c.status)+'</div><p>'+esc(c.primary_text)+'</p><div class="small">Budget: Not set · Media: '+esc(c.media_status)+'</div><div class="small">Creative brief: '+esc(c.creative_brief)+'</div><p><a href="'+esc(c.destination_url)+'" target="_blank" rel="noopener">Store listing</a></p></article>').join('')||'<p class="muted">No campaigns yet. Build drafts from your live Store catalogue.</p>';}
  document.getElementById('refresh').addEventListener('click',refresh);document.getElementById('generate').addEventListener('click',async()=>{const b=document.getElementById('generate');b.disabled=true;b.textContent='Building…';try{const r=await fetch('/api/ai-advertising/generate',{method:'POST'});const j=await r.json();document.getElementById('status').textContent=j.ok?'Created '+j.created+' campaign drafts from '+j.products_used+' catalogue products.':'Could not build drafts: '+(j.error||'unknown');}finally{b.disabled=false;b.textContent='Build my campaign drafts from the Store';await refresh();}});refresh().catch(e=>document.getElementById('status').textContent='Unable to load: '+e.message);
  </script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'" } });
}

export async function handleAIAdvertisingRequest(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/ai-advertising/')) return null;
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return json({ ok: false, error: 'Owner login required.' }, 401);
  if (!env.DB) return json({ ok: false, error: 'Database unavailable.' }, 503);
  await ensureAdTables(env.DB);
  if (path === '/api/ai-advertising/status' && request.method === 'GET') {
    return json({ ok: true, engine: 'PakThai AI Advertising Engine', mode: 'planning_only', spend_enabled: false, owner_approval_required: true,
      platforms: AD_PLATFORMS.map(p => ({ ...p, connection_status: 'not_configured', launch_ready: false })),
      note: 'No ad provider credentials or API adapters are configured in this Worker. Campaign generation is draft-only; no spend is possible.' });
  }
  if (path === '/api/ai-advertising/campaigns' && request.method === 'GET') {
    const rows = await env.DB.prepare(`SELECT id,platform,product_id,campaign_name,objective,primary_text,headline,destination_url,creative_brief,media_url,media_status,daily_budget_pkr,lifetime_budget_pkr,start_date,end_date,status,created_at FROM owner_ad_campaigns ORDER BY created_at DESC,id DESC LIMIT 100`).all();
    return json({ ok: true, campaigns: rows.results || [] });
  }
  if (path === '/api/ai-advertising/generate' && request.method === 'POST') {
    const products = await env.DB.prepare(`SELECT id,handle,title,description,category,image_url,available,updated_at FROM products
      WHERE available=1 AND title IS NOT NULL AND TRIM(title)<>''
      ORDER BY updated_at DESC,id DESC LIMIT 4`).all();
    const list = products.results || [];
    if (!list.length) return json({ ok: false, error: 'No available products were found in the Store catalogue.' }, 409);
    const statements = [];
    for (let i = 0; i < AD_PLATFORMS.length; i++) {
      const platform = AD_PLATFORMS[i];
      const product = list[i % list.length];
      const draft = buildAdCampaignDraft(product, platform.key);
      statements.push(env.DB.prepare(`INSERT INTO owner_ad_campaigns
        (platform,product_id,campaign_name,objective,primary_text,headline,destination_url,creative_brief,media_url,media_status,status)
        VALUES(?,?,?,?,?,?,?,?,?,?,'draft')
        ON CONFLICT(platform,product_id,status) DO UPDATE SET campaign_name=excluded.campaign_name,primary_text=excluded.primary_text,
        headline=excluded.headline,destination_url=excluded.destination_url,creative_brief=excluded.creative_brief,
        media_url=excluded.media_url,media_status=excluded.media_status,updated_at=CURRENT_TIMESTAMP`)
        .bind(draft.platform, product.id, draft.campaign_name, draft.objective, draft.primary_text, draft.headline,
          draft.destination_url, draft.creative_brief, draft.media_url, draft.media_status));
    }
    await env.DB.batch(statements);
    return json({ ok: true, created: statements.length, products_used: list.length, mode: 'planning_only', spend_enabled: false });
  }
  if (path.startsWith('/api/ai-advertising/') && request.method !== 'GET' && path !== '/api/ai-advertising/generate') {
    return json({ ok: false, error: 'Campaign editing and launch are not enabled until provider connections, budget controls and approval workflow are implemented.' }, 409);
  }
  return json({ ok: false, error: 'Not found.' }, 404);
}
