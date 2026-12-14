import { getSession } from './auth-session.js';
import { decryptMetaToken } from './meta-oauth.js';
import { publishInstagramImage, publishThreadsText, instagramImageProxyUrl } from './social-platform-publishers.js';
import { generateSocialCopy } from './social-content-factory.js';
import { refreshGoogleBusinessAccessToken, createGoogleBusinessLocalPost } from './google-business-api.js';
export { handleSocialImageProxy } from './social-platform-publishers.js';

export const SOCIAL_PLATFORMS = Object.freeze([
  { key: 'facebook', label: 'Facebook', mode: 'image_or_text', integration: 'Meta Graph API / Page token' },
  { key: 'instagram', label: 'Instagram', mode: 'image_or_carousel', integration: 'Instagram Graph API / professional account' },
  { key: 'x', label: 'X (Twitter)', mode: 'text', integration: 'X API / OAuth 2.0 write access (not configured)' },
  { key: 'tiktok', label: 'TikTok', mode: 'video', integration: 'TikTok Content Posting API / audited app' },
  { key: 'youtube', label: 'YouTube', mode: 'video', integration: 'YouTube Data API / OAuth and quota' },
  { key: 'threads', label: 'Threads', mode: 'text_or_image', integration: 'Threads API / user token' },
  { key: 'google_business', label: 'Google Business Profile', mode: 'text_or_image', integration: 'Business Profile API / approved project' }
]);

// Owner-approved standing policy: organic-only, five posts per Pakistan date, three connected Meta destinations.
export const SOCIAL_AUTOPUBLISH_PLATFORMS = Object.freeze(['facebook', 'instagram', 'threads']);
export const SOCIAL_AUTOPUBLISH_DAILY_LIMIT = 5;
export const SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES = 60;

const STORE = 'https://pakthai-tech-store.pages.dev/';

export function pakistanDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const out = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return { date: `${out.year}-${out.month}-${out.day}`, hour: Number(out.hour), minute: Number(out.minute) };
}

function cleanText(value, max = 500) {
  const text = String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const boundary = text.lastIndexOf(' ', max);
  return text.slice(0, boundary > 0 ? boundary : max).replace(/[\s,;:.!?-]+$/g, '');
}

function productUrl(product) {
  const handle = cleanText(product.handle, 180);
  return handle ? `https://pakthai-tech-store.pages.dev/products/${encodeURIComponent(handle)}` : STORE;
}

function normalizePublicImageUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const candidate = raw.startsWith('//') ? `https:${raw}` : raw;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' && url.hostname ? url.href : '';
  } catch {
    return '';
  }
}

function productSpotlightLabel(product) {
  const text = `${product.title || ''} ${product.category || ''}`.toLowerCase();
  if (/smart\s?watch|wearable/.test(text)) return 'Smartwatch spotlight';
  if (/earbud|earphone|headphone|\btws\b/.test(text)) return 'Audio accessory spotlight';
  if (/laptop|notebook/.test(text)) return 'Laptop spotlight';
  if (/monitor|display/.test(text)) return 'Monitor spotlight';
  if (/graphics?\s?card|\bgpu\b|\brtx\b|\bgtx\b|radeon/.test(text)) return 'Graphics card spotlight';
  if (/motherboard/.test(text)) return 'Motherboard spotlight';
  if (/processor|\bcpu\b|ryzen|intel core/.test(text)) return 'Processor spotlight';
  if (/\bram\b|memory module|\bddr[345]\b/.test(text)) return 'Memory upgrade spotlight';
  if (/\bssd\b|\bhdd\b|storage/.test(text)) return 'Storage spotlight';
  if (/keyboard|mouse|controller|peripheral|accessor/.test(text)) return 'PC accessory spotlight';
  if (/\bcase\b|casing/.test(text)) return 'PC case spotlight';
  if (/gaming pc|desktop pc|pc build/.test(text)) return 'PC build spotlight';
  const category = cleanText(product.category, 80);
  return category ? `${category} spotlight` : 'Product spotlight';
}

export function buildPlatformDrafts(product) {
  const title = cleanText(product.title, 180);
  const category = cleanText(product.category, 80);
  const url = productUrl(product);
  const image = normalizePublicImageUrl(product.image_url);
  const context = category ? `Category: ${category}. ` : '';
  const spotlight = productSpotlightLabel(product);
  const base = `Featured product: ${title}. ${context}It is listed in the PakThai Tech catalog. Check the current listing and confirm availability, condition and final price before ordering: ${url}`;
  const hashtags = '#PakThaiTech #PakistanPC #ComputerHardware #PCBuildPakistan';

  return [
    { platform: 'facebook', content_type: image ? 'IMAGE' : 'TEXT', caption: `${spotlight} 🔎\n\n${base}\n\n${hashtags}`, media_url: image, media_status: image ? 'ready' : 'not_required', post_url: url },
    { platform: 'instagram', content_type: 'IMAGE', caption: `${spotlight} 📸\n\n${base}\n\n${hashtags}`, media_url: image, media_status: image ? 'ready' : 'needs_image_asset', post_url: url },
    { platform: 'x', content_type: 'TEXT', caption: `${spotlight}: ${cleanText(title, 100)}. Check the PakThai Tech catalog and confirm availability, condition and final price: ${STORE} #PakThaiTech #PCBuildPakistan`.slice(0, 280), media_url: '', media_status: 'not_required', post_url: STORE },
    { platform: 'threads', content_type: 'TEXT', caption: `${spotlight}: ${cleanText(title, 120)}. Check the catalog listing and confirm availability, condition and final price: ${url}`.slice(0, 500), media_url: '', media_status: 'not_required', post_url: url },
    { platform: 'google_business', content_type: image ? 'IMAGE' : 'TEXT', caption: `${spotlight} in the PakThai Tech catalog. ${base}`, media_url: image, media_status: image ? 'ready' : 'not_required', post_url: url },
    { platform: 'tiktok', content_type: 'VIDEO', caption: `${spotlight}: ${title}. Check the current PakThai Tech listing. Confirm availability, condition and final price before ordering. ${hashtags}`, media_url: '', media_status: 'needs_video_asset', video_script: [`Opening: “${spotlight}”`, `Show the exact catalog product: ${title}.`, category ? `On-screen category: ${category}.` : 'Show the product category only if verified in the catalog.', `Close: “Check the PakThai Tech store and confirm current details.”`, url].join(' '), post_url: url },
    { platform: 'youtube', content_type: 'VIDEO', caption: `${title} | PakThai Tech ${spotlight}`, description: `${base}\n\n${hashtags}`, media_url: '', media_status: 'needs_video_asset', video_script: [`${spotlight}: ${title}`, context, 'Show only catalog-backed product details. Do not add unverified specifications, warranty, stock promises or discounts.', `Call to action: Visit ${url}`].join(' '), post_url: url }
  ];
}

async function ensureSocialTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS social_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_date TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      platform TEXT NOT NULL,
      slot_index INTEGER NOT NULL DEFAULT 1,
      content_type TEXT NOT NULL,
      caption TEXT NOT NULL,
      description TEXT,
      media_url TEXT,
      media_status TEXT NOT NULL DEFAULT 'pending',
      video_script TEXT,
      post_url TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      platform_post_id TEXT,
      permalink TEXT,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(post_date, platform, slot_index)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS social_publishing_runs (
      run_date TEXT PRIMARY KEY,
      product_id INTEGER,
      status TEXT NOT NULL,
      posts_created INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS social_product_rotation (
      id INTEGER PRIMARY KEY CHECK(id=1),
      last_product_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare('INSERT OR IGNORE INTO social_product_rotation(id,last_product_id) VALUES(1,0)')
  ]);
  await db.prepare("CREATE TABLE IF NOT EXISTS google_business_connections(id INTEGER PRIMARY KEY CHECK(id=1),refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,granted_scopes TEXT NOT NULL DEFAULT '',connection_status TEXT NOT NULL DEFAULT 'oauth_authorized',accounts_count INTEGER NOT NULL DEFAULT 0,api_error TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS google_business_locations(resource_name TEXT PRIMARY KEY,location_name TEXT NOT NULL,title TEXT NOT NULL DEFAULT '',website_uri TEXT NOT NULL DEFAULT '',can_operate_local_post INTEGER NOT NULL DEFAULT 0,selected INTEGER NOT NULL DEFAULT 0,synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS social_publishing_migrations(version TEXT PRIMARY KEY,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const captionFix = await db.prepare("SELECT version FROM social_publishing_migrations WHERE version='catalog-captions-v1'").first();
  if (!captionFix) {
    const { date } = pakistanDateParts();
    const pending = await db.prepare(`SELECT s.id,s.platform,p.handle,p.title,p.category,p.image_url,p.available
      FROM social_posts s JOIN products p ON p.id=s.product_id
      WHERE s.post_date=? AND s.status='draft' AND s.media_status IN ('not_required','needs_image_asset','needs_video_asset','ready')`).bind(date).all();
    const updates = (pending.results || []).map(row => {
      const draft = buildPlatformDrafts(row).find(item => item.platform === row.platform);
      if (!draft) return null;
      return db.prepare(`UPDATE social_posts SET content_type=?,caption=?,description=?,media_url=?,media_status=?,video_script=?,post_url=?,updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='draft'`).bind(draft.content_type,draft.caption,draft.description||'',draft.media_url||'',draft.media_status,draft.video_script||'',draft.post_url,row.id);
    }).filter(Boolean);
    updates.push(db.prepare("INSERT OR IGNORE INTO social_publishing_migrations(version) VALUES('catalog-captions-v1')"));
    await db.batch(updates);
  }
  const mediaFix = await db.prepare("SELECT version FROM social_publishing_migrations WHERE version='catalog-media-v2'").first();
  if (!mediaFix) {
    const { date } = pakistanDateParts();
    const pending = await db.prepare(`SELECT s.id,s.platform,p.handle,p.title,p.category,p.image_url,p.available
      FROM social_posts s JOIN products p ON p.id=s.product_id
      WHERE s.post_date=? AND s.status='draft' AND s.media_status IN ('not_required','needs_image_asset','ready')`).bind(date).all();
    const updates = (pending.results || []).map(row => {
      const draft = buildPlatformDrafts(row).find(item => item.platform === row.platform);
      if (!draft) return null;
      return db.prepare(`UPDATE social_posts SET content_type=?,caption=?,description=?,media_url=?,media_status=?,video_script=?,post_url=?,updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='draft'`).bind(draft.content_type,draft.caption,draft.description||'',draft.media_url||'',draft.media_status,draft.video_script||'',draft.post_url,row.id);
    }).filter(Boolean);
    updates.push(db.prepare("INSERT OR IGNORE INTO social_publishing_migrations(version) VALUES('catalog-media-v2')"));
    await db.batch(updates);
  }
  // Rebuild only today's still-draft content from its linked catalog product.
  // Published posts are deliberately never edited or deleted by this migration.
  const productCaptionFix = await db.prepare("SELECT version FROM social_publishing_migrations WHERE version='product-specific-captions-v3'").first();
  if (!productCaptionFix) {
    const { date } = pakistanDateParts();
    const pending = await db.prepare(`SELECT s.id,s.platform,p.handle,p.title,p.category,p.image_url,p.available
      FROM social_posts s JOIN products p ON p.id=s.product_id
      WHERE s.post_date=? AND s.status='draft'`).bind(date).all();
    const updates = (pending.results || []).map(row => {
      const draft = buildPlatformDrafts(row).find(item => item.platform === row.platform);
      if (!draft) return null;
      return db.prepare(`UPDATE social_posts SET content_type=?,caption=?,description=?,media_url=?,media_status=?,video_script=?,post_url=?,updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='draft'`).bind(draft.content_type,draft.caption,draft.description||'',draft.media_url||'',draft.media_status,draft.video_script||'',draft.post_url,row.id);
    }).filter(Boolean);
    updates.push(db.prepare("INSERT OR IGNORE INTO social_publishing_migrations(version) VALUES('product-specific-captions-v3')"));
    await db.batch(updates);
  }
  const schema = await db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='social_posts'").first();
  if (schema?.sql && /UNIQUE\s*\(\s*post_date\s*,\s*platform\s*\)/.test(schema.sql)) {
    await db.batch([
      db.prepare(`CREATE TABLE social_posts_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT, post_date TEXT NOT NULL, product_id INTEGER NOT NULL,
        platform TEXT NOT NULL, slot_index INTEGER NOT NULL DEFAULT 1, content_type TEXT NOT NULL,
        caption TEXT NOT NULL, description TEXT, media_url TEXT, media_status TEXT NOT NULL DEFAULT 'pending',
        video_script TEXT, post_url TEXT, status TEXT NOT NULL DEFAULT 'draft', platform_post_id TEXT,
        permalink TEXT, error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(post_date,platform,slot_index)
      )`),
      db.prepare(`INSERT INTO social_posts_v2(id,post_date,product_id,platform,slot_index,content_type,caption,description,media_url,media_status,video_script,post_url,status,platform_post_id,permalink,error,created_at,updated_at)
        SELECT id,post_date,product_id,platform,1,content_type,caption,description,media_url,media_status,video_script,post_url,status,platform_post_id,permalink,error,created_at,updated_at FROM social_posts`),
      db.prepare("DROP TABLE social_posts"),
      db.prepare("ALTER TABLE social_posts_v2 RENAME TO social_posts")
    ]);
  }
}

export async function createDailySocialDrafts(db, now = new Date(), ai = null) {
  await ensureSocialTables(db);
  const { date } = pakistanDateParts(now);
  const prior = await db.prepare('SELECT run_date,status,posts_created FROM social_publishing_runs WHERE run_date=?').bind(date).first();
  if (prior) return { ok: true, duplicate: true, date, posts_created: Number(prior.posts_created || 0), status: prior.status };

  const cursor = await db.prepare('SELECT last_product_id FROM social_product_rotation WHERE id=1').first();
  let lastProductId = Number(cursor?.last_product_id || 0);
  if (!lastProductId) {
    const seed = await db.prepare(`SELECT MAX(product_id) AS last_product_id FROM social_posts
      WHERE platform='facebook' AND post_date=(SELECT MAX(post_date) FROM social_posts WHERE platform='facebook')`).first();
    lastProductId = Number(seed?.last_product_id || 0);
    if (lastProductId) await db.prepare('UPDATE social_product_rotation SET last_product_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=1').bind(lastProductId).run();
  }
  const forward = await db.prepare(`SELECT p.id,p.handle,p.title,p.description,p.category,p.image_url,p.available
    FROM products p
    WHERE p.available=1 AND p.title IS NOT NULL AND TRIM(p.title)<>'' AND p.id>?
    ORDER BY p.id ASC LIMIT 5`).bind(lastProductId).all();
  let eligible = forward.results || [];
  if (eligible.length < 5) {
    const remaining = await db.prepare(`SELECT p.id,p.handle,p.title,p.description,p.category,p.image_url,p.available
      FROM products p WHERE p.available=1 AND p.title IS NOT NULL AND TRIM(p.title)<>'' AND p.id<=?
      ORDER BY p.id ASC LIMIT ?`).bind(lastProductId, 5 - eligible.length).all();
    eligible = eligible.concat(remaining.results || []);
  }
  if (!eligible.length) {
    await db.prepare("INSERT INTO social_publishing_runs(run_date,product_id,status,posts_created,note) VALUES(?,NULL,'skipped',0,?)")
      .bind(date, 'No catalog products eligible without repeating a product inside 14 days.').run();
    return { ok: true, skipped: true, date, posts_created: 0, note: 'No eligible catalog products.' };
  }

  const statements = [];
  let aiGeneratedProducts = 0;
  let aiFallbackProducts = 0;
  const aiFallbackReasons = {};
  for (let i = 0; i < eligible.length; i++) {
    const product = eligible[i];
    const fallbackDrafts = buildPlatformDrafts(product);
    const aiDiagnostics = {};
    const aiDrafts = ai ? await generateSocialCopy(ai, product, fallbackDrafts, aiDiagnostics) : null;
    if (aiDrafts) aiGeneratedProducts++;
    else if (ai) {
      aiFallbackProducts++;
      const reason = String(aiDiagnostics.reason || "unknown").slice(0, 64);
      aiFallbackReasons[reason] = Number(aiFallbackReasons[reason] || 0) + 1;
    }
    for (const draft of (aiDrafts || fallbackDrafts)) {
      statements.push(db.prepare(`INSERT OR IGNORE INTO social_posts
        (post_date,product_id,platform,slot_index,content_type,caption,description,media_url,media_status,video_script,post_url,status)
        VALUES(?,?,?,?,?,?,?,?,?,?,?, 'draft')`).bind(date, product.id, draft.platform, i + 1, draft.content_type, draft.caption, draft.description || '', draft.media_url || '', draft.media_status, draft.video_script || '', draft.post_url));
    }
  }
  const nextCursor = Number(eligible[eligible.length - 1].id);
  statements.push(db.prepare(`INSERT INTO social_product_rotation(id,last_product_id,updated_at) VALUES(1,?,CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET last_product_id=excluded.last_product_id,updated_at=CURRENT_TIMESTAMP`).bind(nextCursor));
  statements.push(db.prepare("INSERT OR IGNORE INTO social_publishing_runs(run_date,product_id,status,posts_created,note) VALUES(?,?, 'drafts_created',?,?)")
    .bind(date, eligible[0].id, eligible.length * SOCIAL_PLATFORMS.length,
      `Rotating catalog selection: product IDs ${eligible[0].id} through ${nextCursor}; AI-generated copy for ${aiGeneratedProducts}/${eligible.length} products; deterministic fallback for ${aiFallbackProducts}; AI fallback reasons: ${JSON.stringify(aiFallbackReasons)}; unsupported destinations remain drafts.`));
  await db.batch(statements);
  const total = statements.length;
  return { ok: true, date, products_used: eligible.length, posts_per_platform: eligible.length, platforms: SOCIAL_PLATFORMS.length, posts_created: total - 2, ai_generated_products: aiGeneratedProducts, ai_fallback_products: aiFallbackProducts, status: 'drafts_created', note: `Selected the next ${eligible.length} available catalog products; AI-generated platform copy succeeded for ${aiGeneratedProducts}/${eligible.length}.` };
}

export function scheduledFacebookSlot(now = new Date()) {
  const { hour, minute } = pakistanDateParts(now);
  if (hour < 12 || hour > 21) return 0;
  const period = Math.floor((hour - 12) / 2);
  // Retry a transiently failed slot every ten minutes until the next scheduled slot begins.
  if (hour % 2 === 0 && minute < 50) return period;
  return period + 1;
}

export function youtubeVideoBuilderStatus(enabled, connectionStatus) {
  if (!enabled) return 'disabled';
  if (connectionStatus === 'reauthorization_required') return 'reauthorization_required';
  if (connectionStatus !== 'connected') return 'waiting_for_connection';
  return 'ready';
}

export function socialPublishFailureStatus(error) {
  const message = String(error?.message || error || "");
  if (error?.name === "AbortError" || error?.name === "TimeoutError" ||
      error instanceof TypeError || /HTTP 5\d\d/i.test(message)) return "publish_unknown";
  if (/HTTP (408|425|429)|rate.?limit|too many calls|not ready yet|temporarily/i.test(message)) return "draft";
  return "publish_blocked";
}

async function publishFacebookDraft(db, env, postId) {
  const post = await db.prepare('SELECT * FROM social_posts WHERE id=?').bind(postId).first();
  if (!post) throw new Error('Draft not found.');
  if (post.status !== 'draft') throw new Error('Only saved drafts can be published; duplicate publishing is blocked.');
  if (post.platform !== 'facebook') throw new Error('Live publishing is currently implemented only for Facebook Pages.');
  if (!post.caption || !String(post.caption).trim()) throw new Error('Post caption is empty.');
  if (post.media_url && !/^https:\/\//i.test(post.media_url)) throw new Error('Media URL must be HTTPS.');
  const listing = await db.prepare('SELECT title,available,image_url FROM products WHERE id=?').bind(post.product_id).first();
  if (!listing || Number(listing.available) !== 1) throw new Error('This catalog item is no longer marked available; review the draft before publishing.');
  const catalogImage = normalizePublicImageUrl(listing.image_url);
  const postImage = normalizePublicImageUrl(post.media_url);
  if (catalogImage && postImage !== catalogImage) {
    throw new Error('Publishing blocked: the draft image does not exactly match this product’s current Store catalog image. Regenerate/review the draft before publishing.');
  }
  if (catalogImage && !postImage) {
    throw new Error('Publishing blocked: this product has a catalog image but the draft is missing it. Regenerate the draft before publishing.');
  }
  const productTitle = cleanText(listing.title, 180).toLowerCase();
  if (!productTitle || !String(post.caption || '').toLowerCase().includes(productTitle)) {
    throw new Error('Publishing blocked: caption does not identify the linked catalog product. Regenerate/review the draft before publishing.');
  }
  const claim = await db.prepare("UPDATE social_posts SET status='publishing',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(postId).run();
  if (!claim.meta?.changes) throw new Error('This draft is already publishing or has changed. Refresh before retrying.');
  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS meta_social_connections(
      id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, external_account_id TEXT NOT NULL,
      external_account_label TEXT NOT NULL DEFAULT '', token_ciphertext TEXT NOT NULL, token_iv TEXT NOT NULL,
      token_key_version INTEGER NOT NULL DEFAULT 1, granted_scopes TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(platform,external_account_id))`).run();
    const connection = await db.prepare("SELECT external_account_id,token_ciphertext,token_iv,token_key_version,granted_scopes FROM meta_social_connections WHERE platform='facebook' AND connection_status='connected' ORDER BY updated_at DESC LIMIT 1").first();
    if (!connection) throw new Error('No connected Facebook Page found. Connect the Page from the Owner dashboard first.');
    const scopes = String(connection.granted_scopes || '').split(',').map(s=>s.trim());
    if (!scopes.includes('pages_manage_posts')) throw new Error('Connected Facebook token is missing pages_manage_posts permission. Reconnect and grant the required permission.');
    const { decryptMetaToken } = await import('./meta-oauth.js');
    const token = await decryptMetaToken({ ciphertext: connection.token_ciphertext, iv: connection.token_iv }, env);
    const endpoint = post.media_url ? 'photos' : 'feed';
    const form = new URLSearchParams();
    if (post.media_url) form.set('url', post.media_url);
    form.set(post.media_url ? 'caption' : 'message', post.caption);
    form.set('access_token', token);
    const response = await fetch('https://graph.facebook.com/v27.0/' + encodeURIComponent(connection.external_account_id) + '/' + endpoint, {
      method: 'POST', body: form, signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok || data.error || !data.id) throw new Error(String(data?.error?.message || 'Facebook Graph API publish failed.').slice(0,220));
    const permalink = data.post_id ? 'https://www.facebook.com/' + data.post_id : 'https://www.facebook.com/' + data.id;
    await db.prepare("UPDATE social_posts SET status='published',platform_post_id=?,permalink=?,error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(String(data.id), permalink, postId).run();
    return { ok: true, platform: 'facebook', post_id: postId, platform_post_id: String(data.id), permalink, status: 'published' };
  } catch (error) {
    const message = String(error?.message || error).slice(0,240);
    const status = socialPublishFailureStatus(error);
    await db.prepare('UPDATE social_posts SET status=?,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=\'publishing\'').bind(status,message,postId).run();
    throw Object.assign(new Error(message), { publishStatus: status });
  }
}

export async function runFacebookCaptionRepair(env, now = new Date(), fetchImpl = fetch) {
  const date = pakistanDateParts(now).date;
  if (date !== "2026-12-09") return { ok:true, skipped:true, reason:"One-time repair is restricted to the Dec 9 Pakistan date." };
  const migrationKey = "facebook_caption_repair_20261209";
  const existing = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(migrationKey).first();
  if (existing?.value === "complete") return { ok:true, skipped:true, reason:"Published-caption repair already completed." };
  const posts = await env.DB.prepare("SELECT s.id,s.platform_post_id,s.caption,p.id AS product_id,p.title,p.category,p.handle,p.image_url,p.available FROM social_posts s JOIN products p ON p.id=s.product_id WHERE s.post_date=? AND s.platform='facebook' AND s.status='published' AND s.platform_post_id IS NOT NULL AND s.caption LIKE 'Building or upgrading a PC?%' ORDER BY s.slot_index LIMIT 5").bind(date).all();
  const rows = posts.results || [];
  if (!rows.length) {
    await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(migrationKey,"complete").run();
    return { ok:true, skipped:true, repaired:0, reason:"No still-generic published captions remain." };
  }
  const connection = await env.DB.prepare("SELECT external_account_id,token_ciphertext,token_iv,granted_scopes FROM meta_social_connections WHERE platform='facebook' AND connection_status='connected' ORDER BY updated_at DESC LIMIT 1").first();
  if (!connection) return { ok:false, pending:true, reason:"No connected Facebook Page token; published captions were not changed." };
  if (!String(connection.granted_scopes || "").split(",").map(x=>x.trim()).includes("pages_manage_posts")) return { ok:false, pending:true, reason:"Facebook token lacks pages_manage_posts; published captions were not changed." };
  const token = await decryptMetaToken({ ciphertext:connection.token_ciphertext, iv:connection.token_iv },env);
  const summary = { ok:false, date, scanned:rows.length, repaired:0, failed:0, results:[] };
  for (const row of rows) {
    try {
      if (Number(row.available) !== 1) throw new Error("Linked product is not currently available; public post was left unchanged for Owner review.");
      const draft = buildPlatformDrafts(row).find(x=>x.platform==="facebook");
      if (!draft || !draft.caption || draft.caption === row.caption) continue;
      const postId = String(row.platform_post_id);
      const updateResponse = await fetchImpl("https://graph.facebook.com/v27.0/"+encodeURIComponent(postId), {
        method:"POST", body:new URLSearchParams({ message:draft.caption, access_token:token }), signal:AbortSignal.timeout(15000)
      });
      const updateData = await updateResponse.json().catch(()=>({}));
      if (!updateResponse.ok || updateData.error || updateData.success !== true) throw new Error(String(updateData.error?.message||"Facebook caption edit was not confirmed.").slice(0,180));
      const verifyUrl = new URL("https://graph.facebook.com/v27.0/"+encodeURIComponent(postId));
      verifyUrl.search = new URLSearchParams({ fields:"message", access_token:token }).toString();
      const verifyResponse = await fetchImpl(verifyUrl.toString(),{signal:AbortSignal.timeout(12000)});
      const verifyData = await verifyResponse.json().catch(()=>({}));
      if (!verifyResponse.ok || verifyData.error || String(verifyData.message||"") !== draft.caption) throw new Error("Facebook accepted the edit but caption verification did not match.");
      await env.DB.prepare("UPDATE social_posts SET caption=?,error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='published'").bind(draft.caption,Number(row.id)).run();
      summary.repaired++;
      summary.results.push({ post_id:Number(row.id), provider_id:postId, verified:true });
    } catch(error) {
      summary.failed++;
      const message=String(error?.message||error).slice(0,220);
      await env.DB.prepare("UPDATE social_posts SET error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='published'").bind(message,Number(row.id)).run();
      summary.results.push({ post_id:Number(row.id), verified:false, error:message });
    }
  }
  if (summary.failed===0) {
    summary.ok=true;
    await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(migrationKey,"complete").run();
  }
  await env.DB.prepare("INSERT INTO settings(key,value) VALUES('facebook_caption_repair_last_status',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(summary)).run();
  return summary;
}

async function publishMetaDraft(db, env, postId, platform) {
  const post = await db.prepare('SELECT * FROM social_posts WHERE id=?').bind(postId).first();
  if (!post || post.platform !== platform) throw new Error('A saved ' + platform + ' draft is required.');
  if (post.status !== 'draft') throw new Error('Only saved drafts can be published; duplicate publishing is blocked.');
  if (!String(post.caption || '').trim()) throw new Error('Post caption is empty.');
  const listing = await db.prepare('SELECT title,available,image_url FROM products WHERE id=?').bind(post.product_id).first();
  if (!listing || Number(listing.available) !== 1) throw new Error('The linked Store product is no longer available.');
  const productTitle = cleanText(listing.title, platform === 'threads' ? 120 : 180).toLowerCase();
  if (!productTitle || !String(post.caption).toLowerCase().includes(productTitle)) throw new Error('Publish blocked: caption does not identify its linked catalog product.');
  if (platform === 'instagram') {
    const catalogImage = normalizePublicImageUrl(listing.image_url);
    const draftImage = normalizePublicImageUrl(post.media_url);
    if (!catalogImage || draftImage !== catalogImage) throw new Error('Publish blocked: Instagram draft image is not the exact linked catalog image.');
    instagramImageProxyUrl(catalogImage); // validates the exact Shopify catalog source; WebP is served as a free, cached Cloudflare JPEG transform.
  }
  const connection = await db.prepare('SELECT external_account_id,token_ciphertext,token_iv,granted_scopes,token_expires_at FROM meta_social_connections WHERE platform=? AND connection_status=\'connected\' ORDER BY updated_at DESC LIMIT 1').bind(platform).first();
  if (!connection) throw new Error('No connected ' + platform + ' account is available.');
  const requiredScope = platform === 'instagram' ? 'instagram_content_publish' : 'threads_content_publish';
  if (!String(connection.granted_scopes || '').split(',').map(x=>x.trim()).includes(requiredScope)) throw new Error('Connected ' + platform + ' token is missing ' + requiredScope + '. Reconnect and grant the permission.');
  const expiry = Date.parse(connection.token_expires_at || '');
  if (Number.isFinite(expiry) && expiry <= Date.now() + 5 * 60 * 1000) throw new Error('The ' + platform + ' access token is expired or expires soon. Refresh the official account connection.');
  const token = await decryptMetaToken({ ciphertext: connection.token_ciphertext, iv: connection.token_iv }, env);
  const claim = await db.prepare("UPDATE social_posts SET status='publishing',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(postId).run();
  if (!claim.meta?.changes) throw new Error('This draft is already publishing or has changed.');
  try {
    const published = platform === 'instagram'
      ? await publishInstagramImage({ accountId: connection.external_account_id, accessToken: token, imageUrl: instagramImageProxyUrl(post.media_url), caption: post.caption })
      : await publishThreadsText({ accountId: connection.external_account_id, accessToken: token, text: post.caption });
    await db.prepare("UPDATE social_posts SET status='published',platform_post_id=?,permalink=?,error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(published.id,published.permalink,postId).run();
    return { ok:true, platform, post_id:postId, platform_post_id:published.id, permalink:published.permalink, status:'published' };
  } catch (error) {
    const message = String(error?.message || error).slice(0,240);
    const status = socialPublishFailureStatus(error);
    await db.prepare("UPDATE social_posts SET status=?,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(status,message,postId).run();
    throw Object.assign(new Error(message), { publishStatus:status });
  }
}

async function publishGoogleBusinessDraft(db, env, postId) {
  const post = await db.prepare("SELECT * FROM social_posts WHERE id=?").bind(postId).first();
  if (!post || post.platform !== "google_business" || post.status !== "draft") throw new Error("A saved Google Business Profile draft is required.");
  const listing = await db.prepare("SELECT title,available,image_url,handle FROM products WHERE id=?").bind(post.product_id).first();
  if (!listing || Number(listing.available) !== 1) throw new Error("The linked Store product is no longer available.");
  const productTitle = cleanText(listing.title, 180).toLowerCase();
  if (!productTitle || !String(post.caption || "").toLowerCase().includes(productTitle)) throw new Error("Google Business post caption does not identify its linked catalog product.");
  const catalogImage = normalizePublicImageUrl(listing.image_url);
  const draftImage = normalizePublicImageUrl(post.media_url);
  if (catalogImage && draftImage !== catalogImage) throw new Error("Google Business post image does not match the exact current catalog image.");
  const connection = await db.prepare("SELECT refresh_token_ciphertext,refresh_token_iv FROM google_business_connections WHERE id=1 AND connection_status='connected'").first();
  const location = await db.prepare("SELECT resource_name,can_operate_local_post FROM google_business_locations WHERE selected=1 AND synced_at>datetime('now','-30 days') LIMIT 1").first();
  if (!connection || !location) throw new Error("Google Business Profile API approval, account connection and selected location are required.");
  if (Number(location.can_operate_local_post) !== 1) throw new Error("The selected Google Business Profile location is not eligible to create local posts.");
  const claim = await db.prepare("UPDATE social_posts SET status='publishing',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(postId).run();
  if (!claim.meta?.changes) throw new Error("This Google Business draft is already publishing or has changed.");
  try {
    const auth = await refreshGoogleBusinessAccessToken(env, connection);
    const published = await createGoogleBusinessLocalPost({
      accessToken: auth.accessToken,
      locationName: location.resource_name,
      summary: post.caption,
      mediaUrl: catalogImage || undefined,
      actionUrl: post.post_url || undefined
    });
    await db.prepare("UPDATE social_posts SET status='published',platform_post_id=?,permalink=NULL,error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(published.id,postId).run();
    return { ok:true, platform:"google_business", post_id:postId, platform_post_id:published.id, status:"published", provider_state:published.state };
  } catch(error) {
    const message=String(error?.message||error).slice(0,240);
    const status=socialPublishFailureStatus(error);
    await db.prepare("UPDATE social_posts SET status=?,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(status,message,postId).run();
    throw Object.assign(new Error(message),{publishStatus:status});
  }
}

export async function runScheduledSocialPublisher(env, now = new Date()) {
  if (String(env.SOCIAL_AUTOPUBLISH_ENABLED || 'false').toLowerCase() !== 'true') return { ok:true, skipped:true, reason:'Automatic public publishing is disabled; saved drafts are preserved.' };
  const slot = scheduledFacebookSlot(now);
  if (slot < 1 || slot > SOCIAL_AUTOPUBLISH_DAILY_LIMIT) return { ok:true, skipped:true, reason:'Outside the five approved Pakistan-time publishing slots.' };
  if (!env.DB) return { ok:false, error:'Database unavailable.' };
  await ensureSocialTables(env.DB);
  const { date } = pakistanDateParts(now);
  // Hard allowlist: TikTok, YouTube, X and Google Business can never enter this scheduled publisher.
  const results = await Promise.all(SOCIAL_AUTOPUBLISH_PLATFORMS.map(async platform => {
    const post = await env.DB.prepare("SELECT id FROM social_posts WHERE post_date=? AND platform=? AND slot_index=? AND status='draft' AND updated_at<=datetime('now',?) ORDER BY id LIMIT 1").bind(date,platform,slot,`-${SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES} minutes`).first();
    if (!post) return { ok:true, platform, skipped:true, reason:'No eligible saved draft for this slot.' };
    try {
      const result = platform === 'facebook'
        ? await publishFacebookDraft(env.DB,env,Number(post.id))
        : await publishMetaDraft(env.DB,env,Number(post.id),platform);
      return result;
    } catch(error) {
      const status = error?.publishStatus || socialPublishFailureStatus(error);
      if (!error?.publishStatus) {
        await env.DB.prepare("UPDATE social_posts SET status=?,error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'")
          .bind(status,String(error?.message||error).slice(0,240),Number(post.id)).run();
      }
      return { ok:false, platform, post_id:Number(post.id), status, error:String(error?.message||error).slice(0,240) };
    }
  }));
  return { ok:results.every(x=>x.ok), date, slot, daily_limit_per_platform:SOCIAL_AUTOPUBLISH_DAILY_LIMIT, retry_cooldown_minutes:SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES, platforms:results };
}

export async function handleSocialPublishingRequest(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/social-publishing/')) return null;
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return new Response(JSON.stringify({ ok: false, error: 'Owner login required.' }), { status: 401, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  if (!env.DB) return new Response(JSON.stringify({ ok: false, error: 'Database unavailable.' }), { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' } });
  await ensureSocialTables(env.DB);
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

  if (path === '/api/social-publishing/status' && request.method === 'GET') {
    const latest = await env.DB.prepare('SELECT * FROM social_publishing_runs ORDER BY run_date DESC LIMIT 1').first();
    const counts = await env.DB.prepare('SELECT status,COUNT(*) AS count FROM social_posts GROUP BY status').all();
    const platformCounts = await env.DB.prepare('SELECT platform,COUNT(*) AS count,MAX(post_date) AS latest_date FROM social_posts GROUP BY platform').all();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS meta_social_connections(
      id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL, external_account_id TEXT NOT NULL,
      external_account_label TEXT NOT NULL DEFAULT '', token_ciphertext TEXT NOT NULL, token_iv TEXT NOT NULL,
      token_key_version INTEGER NOT NULL DEFAULT 1, granted_scopes TEXT NOT NULL DEFAULT '',
      token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(platform,external_account_id))`).run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS tiktok_social_connections(
      id INTEGER PRIMARY KEY AUTOINCREMENT, open_id TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '', access_token_ciphertext TEXT NOT NULL, access_token_iv TEXT NOT NULL,
      refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL, granted_scopes TEXT NOT NULL DEFAULT '',
      access_token_expires_at TEXT, refresh_token_expires_at TEXT, connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`).run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS youtube_social_connections(
      id INTEGER PRIMARY KEY CHECK(id=1), refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL,
      granted_scopes TEXT NOT NULL DEFAULT '', access_token_expires_at TEXT,
      connection_status TEXT NOT NULL DEFAULT 'connected',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`).run();
    const connections = await env.DB.prepare("SELECT platform,external_account_label,granted_scopes,connection_status,token_expires_at FROM meta_social_connections ORDER BY platform,external_account_label").all();
    const connected = connections.results || [];
    const tiktokRows = await env.DB.prepare("SELECT display_name,granted_scopes,connection_status,access_token_expires_at FROM tiktok_social_connections ORDER BY updated_at DESC LIMIT 1").all();
    const tiktokConnection = (tiktokRows.results || []).find(c => c.connection_status === 'connected');
    const youtubeConnection = await env.DB.prepare("SELECT granted_scopes,connection_status FROM youtube_social_connections WHERE id=1").first();
    const googleBusinessConnection = await env.DB.prepare("SELECT connection_status,accounts_count FROM google_business_connections WHERE id=1").first();
    const googleBusinessLocation = await env.DB.prepare("SELECT title,can_operate_local_post FROM google_business_locations WHERE selected=1 AND synced_at>datetime('now','-30 days') LIMIT 1").first();
    return json({ ok: true, engine: 'PakThai AI Social Publishing', mode: String(env.SOCIAL_AUTOPUBLISH_ENABLED || 'false').toLowerCase() === 'true' ? 'ai_content_factory_with_organic_autopublish' : 'drafts_and_manual_publish', auto_publish_enabled: String(env.SOCIAL_AUTOPUBLISH_ENABLED || 'false').toLowerCase() === 'true', auto_publish_policy: { platforms: String(env.SOCIAL_AUTOPUBLISH_ENABLED || 'false').toLowerCase() === 'true' ? SOCIAL_AUTOPUBLISH_PLATFORMS : [], daily_limit_per_platform: SOCIAL_AUTOPUBLISH_DAILY_LIMIT, retry_cooldown_minutes: SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES, paid_ads_enabled: false, excluded_platforms: ['tiktok','youtube','x','google_business'] }, content_factory: { ai_copy_enabled: Boolean(env.AI && typeof env.AI.run === 'function'), copy_model: '@cf/zai-org/glm-4.7-flash', video_scripts_enabled: true, youtube_video_builder_enabled: String(env.YOUTUBE_VIDEO_BUILDER_ENABLED || 'false').toLowerCase() === 'true', youtube_video_builder_status: youtubeVideoBuilderStatus(String(env.YOUTUBE_VIDEO_BUILDER_ENABLED || 'false').toLowerCase() === 'true', youtubeConnection?.connection_status), video_file_rendering_enabled: youtubeVideoBuilderStatus(String(env.YOUTUBE_VIDEO_BUILDER_ENABLED || 'false').toLowerCase() === 'true', youtubeConnection?.connection_status) === 'ready', video_note: youtubeVideoBuilderStatus(String(env.YOUTUBE_VIDEO_BUILDER_ENABLED || 'false').toLowerCase() === 'true', youtubeConnection?.connection_status) === 'reauthorization_required' ? 'PAUSED: Google rejected the saved YouTube refresh token. Reconnect YouTube before rendering or uploading. Existing drafts are preserved; no public upload is attempted.' : youtubeVideoBuilderStatus(String(env.YOUTUBE_VIDEO_BUILDER_ENABLED || 'false').toLowerCase() === 'true', youtubeConnection?.connection_status) === 'ready' ? 'The latest daily batch remains PRIVATE-only; five separately approved Dec 10 videos are PUBLIC and verified. Future uploads remain PRIVATE by default.' : 'The free cloud video builder is waiting for a connected YouTube account with youtube.upload permission.' }, manual_publish_enabled: connected.some(c=>['facebook','instagram','threads'].includes(c.platform)&&c.connection_status==='connected'), platforms: SOCIAL_PLATFORMS.map(p => ({ ...p, connection_status: p.key==='tiktok' ? (tiktokConnection ? 'connected' : 'not_connected') : p.key==='youtube' ? (youtubeConnection?.connection_status || 'not_connected') : p.key==='google_business' ? (googleBusinessConnection?.connection_status || 'not_connected') : (connected.some(c=>c.platform===p.key&&c.connection_status==='connected') ? 'connected' : 'not_connected'), account_label: p.key==='tiktok' ? (tiktokConnection?.display_name || '') : p.key==='youtube' && youtubeConnection ? (youtubeConnection.connection_status==='reauthorization_required' ? 'Google reauthorization required' : 'Google account authorized') : p.key==='google_business' && googleBusinessConnection ? 'Accounts found: ' + Number(googleBusinessConnection.accounts_count||0) : (connected.find(c=>c.platform===p.key&&c.connection_status==='connected')?.external_account_label || ''), publish_ready: p.key==='facebook' ? connected.some(c=>c.platform==='facebook'&&c.connection_status==='connected'&&String(c.granted_scopes||'').split(',').includes('pages_manage_posts')) : p.key==='instagram' ? connected.some(c=>c.platform==='instagram'&&c.connection_status==='connected'&&String(c.granted_scopes||'').split(',').includes('instagram_content_publish')) : p.key==='threads' ? connected.some(c=>c.platform==='threads'&&c.connection_status==='connected'&&String(c.granted_scopes||'').split(',').includes('threads_content_publish')) : p.key==='google_business' ? googleBusinessConnection?.connection_status==='connected' && Number(googleBusinessLocation?.can_operate_local_post)===1 : false })), latest_run: latest || null, counts: counts.results || [], platform_counts: platformCounts.results || [], note: 'Cloudflare Cron prepares five drafts per destination at 00:00–00:50 PKT and publishes up to five organic posts per day on Facebook, Instagram and Threads at 12:50, 14:50, 16:50, 18:50 and 20:50 PKT. This runs independently of the Owner dashboard and PC. TikTok remains gated by Production app review; YouTube uploads remain PRIVATE-only; X and Google Business remain draft-only. Paid ads, boosts, paid tools and paid video generation remain OFF.' });
  }

  if (path === '/api/social-publishing/drafts' && request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT id,post_date,product_id,platform,slot_index,content_type,caption,description,media_url,media_status,video_script,post_url,status,permalink,error,created_at FROM social_posts ORDER BY post_date DESC,platform LIMIT 100').all();
    return json({ ok: true, drafts: rows.results || [] });
  }

  if (path === '/api/social-publishing/generate' && request.method === 'POST') {
    const result = await createDailySocialDrafts(env.DB, new Date(), env.AI);
    return json(result, result.ok ? 200 : 500);
  }

  if (path === '/api/social-publishing/publish' && request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ ok: false, error: 'Valid JSON is required.' }, 400); }
    const postId = Number(body?.post_id);
    if (!Number.isSafeInteger(postId) || postId < 1) return json({ ok: false, error: 'A valid post_id is required.' }, 400);
    const target = await env.DB.prepare('SELECT platform FROM social_posts WHERE id=?').bind(postId).first();
    if (!target) return json({ ok:false, error:'Saved draft not found.' },404);
    try {
      const result = target.platform === 'facebook'
        ? await publishFacebookDraft(env.DB,env,postId)
        : ['instagram','threads'].includes(target.platform)
          ? await publishMetaDraft(env.DB,env,postId,target.platform)
          : target.platform === 'google_business'
            ? await publishGoogleBusinessDraft(env.DB,env,postId)
            : null;
      if (!result) return json({ok:false,error:'This destination is draft-only until its official publishing approval and media requirements are complete.'},409);
      return json(result);
    } catch (error) {
      const status = error?.publishStatus || 'draft';
      const message = String(error?.message || error).slice(0,240);
      return json({ ok: false, error: message, status }, status === 'draft' ? 502 : 409);
    }
  }

  return json({ ok: false, error: 'Not found.' }, 404);
}


export async function handleSocialPublishingPage(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== '/social-publishing') return null;
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const session = await getSession(request, env);
  if (session?.role !== 'owner') return new Response('Owner login required.', { status: 401 });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PakThai Social Publishing</title><meta name="theme-color" content="#101722"><link rel="icon" type="image/png" sizes="192x192" href="https://pakthai-tech-store.pages.dev/icons/icon-192.png?v=6"><link rel="apple-touch-icon" href="https://pakthai-tech-store.pages.dev/icons/icon-192.png?v=6"><style>
  :root{color-scheme:dark}body{font:15px/1.5 system-ui,Arial;background:#101722;color:#edf2f7;margin:0;padding:24px}main{max-width:1050px;margin:auto}h1{margin:0 0 6px}.muted{color:#aab6c5}.panel{background:#1a2635;border:1px solid #314156;border-radius:14px;padding:16px;margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}.item{background:#111c29;border:1px solid #34465d;border-radius:10px;padding:12px;overflow-wrap:anywhere}button,a{display:inline-block;border:0;border-radius:9px;padding:10px 14px;font-weight:700;cursor:pointer;text-decoration:none}button{background:#77d3b2;color:#10221d}a{background:#34465d;color:#fff;margin-left:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}.status{font-weight:700}.warn{color:#ffd28b}.small{font-size:13px;color:#aab6c5}
  </style></head><body><main><h1>PakThai AI Social Publishing</h1><p class="muted">AI-assisted organic content engine · 5 drafts per destination daily · 3 auto-publish destinations · Pakistan time</p>
  <div class="panel"><div id="status" class="status">Loading engine status…</div><p class="small">Automatic cloud schedule: daily preparation 00:00–00:50 PKT; publishing slots 12:50, 14:50, 16:50, 18:50 and 20:50 PKT. This continues even when your computer and this dashboard are closed.</p><p id="note" class="small"></p><div id="platforms" class="grid"></div><p><button id="generate">Generate drafts now</button><button id="refresh" style="background:#34465d;color:#fff;margin-left:8px">Refresh</button><span class="small" style="margin-left:8px">5 previously approved YouTube videos: PUBLIC and verified</span><a href="/oauth/meta/facebook/start">Connect Facebook Page</a><a href="/oauth/meta/instagram/start">Connect Instagram</a><a href="/oauth/tiktok/start">Connect TikTok</a><a href="/api/tiktok/status" target="_blank" rel="noopener">TikTok connection status</a><a href="/oauth/youtube/start">Reconnect YouTube (Google approval)</a><a href="/api/youtube/status" target="_blank" rel="noopener">YouTube connection status</a><a href="/oauth/threads/start">Connect Threads</a><a href="/api/threads/status" target="_blank" rel="noopener">Threads connection status</a><a href="/oauth/google-business/start">Connect Google Business Profile</a><a href="/api/google-business/status" target="_blank" rel="noopener">Google Business connection status</a><a href="/api/google-business/locations" target="_blank" rel="noopener">Refresh Google Business locations</a><a href="/api/meta-social/status" target="_blank" rel="noopener">Meta connection status</a><a href="/ai-advertising">AI Advertising</a><a href="/">Back to Engine</a></p><details class="panel" open><summary style="cursor:pointer;font-weight:700">Video system blockers - exact actions required</summary><div style="padding-top:12px"><p><b>YouTube:</b> The five videos separately approved on Dec 10 are PUBLIC and verified. The latest daily batch remains PRIVATE; future uploads stay PRIVATE until separately approved. The free GitHub Actions builder uploads directly to YouTube and does not require temporary R2 MP4 storage.</p><p><b>Media storage:</b> The R2 bucket is available, but is not required by the current YouTube builder. Avoid extra storage usage unless a future platform needs it.</p><p><b>TikTok:</b> The Developer Portal currently shows the Production app as Draft, not In review. History shows the previous submission was recalled on Dec 9. A demo video is attached; review comments must be checked and the submission resubmitted before TikTok can review it. Production posting stays disabled until approval. Sandbox Inbox Draft remains separate.</p><p><b>X:</b> Official write access is not configured. <b>Google Business:</b> API project approval and an authorized PakThai location are still required. These approvals cannot be bypassed by code.</p><p><b>Other platforms:</b> Facebook, Instagram and Threads use the approved organic auto-publishing schedule (maximum five posts per platform per day). TikTok, YouTube, X and Google Business remain draft/private-only or approval-gated. No duplicate drafts are generated by this status panel.</p></div></details><p class="warn">Organic auto-publishing is ON for Facebook, Instagram and Threads only, with a maximum of five posts per platform per Pakistan date. TikTok, YouTube, X and Google Business remain excluded from auto-publishing. Paid ads and boosts remain OFF.</p></div>
  <h2>Saved drafts</h2><div id="drafts" class="grid"></div>
  </main><script>
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function refresh(){const s=await fetch('/api/social-publishing/status',{cache:'no-store'});const j=await s.json();const publishReady=Object.fromEntries((j.platforms||[]).map(p=>[p.key,p.publish_ready]));document.getElementById('status').textContent='Mode: '+j.mode+' · Auto-publish: '+(j.auto_publish_enabled?'ON':'OFF');document.getElementById('note').textContent=(j.note||'')+' YouTube video builder: '+(j.content_factory?.youtube_video_builder_status==='reauthorization_required'?'PAUSED ? Google reauthorization required; video generation/upload stopped':j.content_factory?.youtube_video_builder_status==='ready'?'READY ? latest batch PRIVATE; 5 approved videos PUBLIC verified':'WAITING ? YouTube authorization required');document.getElementById('platforms').innerHTML=(j.platforms||[]).map(p=>'<div class="item"><b>'+esc(p.label)+'</b><div class="small">Connection: '+esc(p.connection_status)+'</div><div class="small">Requirement: '+esc(p.integration)+'</div></div>').join('');const r=await fetch('/api/social-publishing/drafts',{cache:'no-store'});const d=await r.json();document.getElementById('drafts').innerHTML=(d.drafts||[]).map(p=>'<div class="item"><b>'+esc(p.platform)+' · #'+esc(p.slot_index||1)+' · '+esc(p.post_date)+'</b><div class="small">Status: '+esc(p.status)+' · Media: '+esc(p.media_status)+'</div><pre>'+esc(p.caption)+'</pre>'+(p.video_script?'<details><summary>Video script</summary><pre>'+esc(p.video_script)+'</pre></details>':'')+(p.platform==='tiktok'&&p.status==='draft'&&p.media_status!=='uploaded_to_tiktok'?'<form data-tiktok-upload data-post-id="'+esc(p.id)+'" style="margin-top:12px"><label class="small">Video file (MP4, MOV or WebM; up to 64 MB; under 5 MB uploads whole)</label><input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required style="display:block;margin:8px 0;color:#edf2f7"><button type="submit">Upload to TikTok as draft</button></form>':(p.platform==='tiktok'&&p.media_status==='uploaded_to_tiktok'?'<p class="small">Uploaded to TikTok Inbox — open TikTok to review and publish manually.</p>':''))+(p.platform==='youtube'&&p.status==='draft'&&(!p.platform_post_id||String(p.platform_post_id).startsWith('uploading:'))&&p.media_status!=='uploaded_private'&&!j.content_factory?.youtube_video_builder_enabled?'<form data-youtube-upload data-post-id="'+esc(p.id)+'" style="margin-top:12px"><label class="small">YouTube video (MP4, MOV or WebM; up to 64 MB)</label><input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required style="display:block;margin:8px 0;color:#edf2f7"><button type="submit">Upload to YouTube as PRIVATE</button><p class="small">Private only · max 5 uploads/day · no automatic publishing</p></form>':(p.platform==='youtube'&&j.content_factory?.youtube_video_builder_enabled&&p.media_status!=='uploaded_private'?'<p class="small">Cloud video builder: '+esc(j.content_factory?.youtube_video_builder_status||'waiting')+'. Draft status: '+esc(p.media_status)+'. Upload is PRIVATE only.</p>':(p.platform==='youtube'&&p.media_status==='uploaded_private'?'<p class="small">Uploaded as PRIVATE. Review in YouTube Studio; it is not public.</p>':'')))+(p.error?'<p class="warn">'+esc(p.error)+'</p>':'')+(p.post_url?'<a href="'+esc(p.post_url)+'" target="_blank" rel="noopener">Store listing</a>':'')+(['facebook','instagram','threads'].includes(p.platform)&&p.status==='draft'&&publishReady[p.platform]?'<button data-publish-id="'+esc(p.id)+'" data-publish-platform="'+esc(p.platform)+'" style="margin-top:10px">Publish to '+esc(p.platform)+'</button>':'')+(p.permalink?'<a href="'+esc(p.permalink)+'" target="_blank" rel="noopener">View published post</a>':'')+'</div>').join('')||'<p class="muted">No drafts yet. Generate drafts now or wait for the automatic midnight PKT run.</p>';document.querySelectorAll('[data-publish-id]').forEach(btn=>btn.addEventListener('click',async()=>{const platform=btn.dataset.publishPlatform||'social account';if(!confirm('Publish this draft to the connected '+platform+' account? This will create a real public post.'))return;btn.disabled=true;btn.textContent='Publishing...';try{const response=await fetch('/api/social-publishing/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({post_id:Number(btn.dataset.publishId)})});const result=await response.json();document.getElementById('status').textContent=result.ok?'Published to '+platform+': '+(result.permalink||'provider confirmed'):'Publish failed: '+(result.error||'unknown');}catch(error){document.getElementById('status').textContent='Publish failed: '+error.message;}await refresh();}));document.querySelectorAll('[data-tiktok-upload]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');const file=form.querySelector('input[type=file]').files[0];if(!file)return;const data=new FormData();data.set('post_id',form.dataset.postId);data.set('video',file,file.name);button.disabled=true;button.textContent='Uploading…';try{const response=await fetch('/api/tiktok/upload-draft',{method:'POST',body:data});const result=await response.json();document.getElementById('status').textContent=result.ok?result.message:'TikTok upload failed: '+(result.error||'unknown');}catch(error){document.getElementById('status').textContent='TikTok upload failed: '+error.message;}await refresh();}));document.querySelectorAll('[data-youtube-upload]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();if(!confirm('Upload this video to YouTube as PRIVATE? It will not be public. You can review it in YouTube Studio.'))return;const button=form.querySelector('button');const file=form.querySelector('input[type=file]').files[0];if(!file)return;const data=new FormData();data.set('post_id',form.dataset.postId);data.set('video',file,file.name);button.disabled=true;button.textContent='Uploading privately…';try{const response=await fetch('/api/youtube/upload-private',{method:'POST',body:data});const result=await response.json();document.getElementById('status').textContent=result.ok?result.message:'YouTube upload failed: '+(result.error||'unknown');}catch(error){document.getElementById('status').textContent='YouTube upload failed: '+error.message;}await refresh();}));}
  document.getElementById('refresh').addEventListener('click',refresh);document.getElementById('generate').addEventListener('click',async()=>{const b=document.getElementById('generate');b.disabled=true;b.textContent='Generating…';try{const r=await fetch('/api/social-publishing/generate',{method:'POST'});const j=await r.json();document.getElementById('status').textContent=j.ok?'Draft generation: '+(j.status||'complete'):'Draft generation failed: '+(j.error||'unknown');}finally{b.disabled=false;b.textContent="Generate drafts now";await refresh();}});refresh().catch(e=>document.getElementById('status').textContent='Unable to load status: '+e.message);
  </script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'" } });
}

export function isScheduledSocialDraftWindow(now = new Date()) {
  const local = pakistanDateParts(now);
  return local.hour === 0 && local.minute <= 50 && local.minute % 10 === 0;
}

export async function runScheduledSocialDraft(env, now = new Date()) {
  if (!env.DB) return { ok: false, error: 'Database unavailable.' };
  // The 00:00–00:50 PKT window is the normal run time. If Cloudflare Cron
  // missed that window (or the Worker was just deployed), the next ten-minute
  // Cron tick catches up once. The Pakistan-date run key prevents duplicates.
  await ensureSocialTables(env.DB);
  const { date } = pakistanDateParts(now);
  const prior = await env.DB.prepare('SELECT run_date,status,posts_created FROM social_publishing_runs WHERE run_date=?').bind(date).first();
  if (prior) return { ok: true, skipped: true, duplicate: true, date, posts_created: Number(prior.posts_created || 0), status: prior.status };
  return createDailySocialDrafts(env.DB, now, env.AI);
}

