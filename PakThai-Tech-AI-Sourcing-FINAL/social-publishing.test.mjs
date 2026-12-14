import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCIAL_PLATFORMS, SOCIAL_AUTOPUBLISH_PLATFORMS, SOCIAL_AUTOPUBLISH_DAILY_LIMIT, SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES, buildPlatformDrafts, pakistanDateParts, scheduledFacebookSlot, socialPublishFailureStatus, youtubeVideoBuilderStatus, runFacebookCaptionRepair, runScheduledSocialPublisher } from './src/social-publishing.js';
import { encryptMetaToken } from './src/meta-oauth.js';

test('scheduled public publishing is OFF by default and preserves drafts', async () => {
  const result = await runScheduledSocialPublisher({}, new Date('2026-12-10T12:50:00.000Z'));
  assert.equal(result.ok, true);
  assert.equal(result.skipped, true);
  assert.match(result.reason, /disabled/i);
});

test('standing auto-publish allowlist is five posts per day on Facebook, Instagram and Threads only', async () => {
  assert.deepEqual(SOCIAL_AUTOPUBLISH_PLATFORMS, ['facebook','instagram','threads']);
  assert.equal(SOCIAL_AUTOPUBLISH_DAILY_LIMIT, 5);
  assert.equal(SOCIAL_AUTOPUBLISH_RETRY_COOLDOWN_MINUTES, 60);
  const queries=[];
  const db={
    prepare(sql){let args=[];const statement={
      bind(...values){args=values;return statement;},
      async first(){if(sql.includes('SELECT id FROM social_posts WHERE post_date=?')){queries.push({sql,args});return null;}return null;},
      async all(){return {results:[]};},
      async run(){return {meta:{changes:0}};}
    };return statement;},
    async batch(){return []}
  };
  const result=await runScheduledSocialPublisher({SOCIAL_AUTOPUBLISH_ENABLED:'true',DB:db},new Date('2026-12-10T07:50:00.000Z'));
  assert.equal(result.slot,1);
  assert.equal(result.daily_limit_per_platform,5);
  assert.deepEqual(result.platforms.map(x=>x.platform),['facebook','instagram','threads']);
  assert.deepEqual(queries.map(x=>x.args[1]),['facebook','instagram','threads']);
  assert.ok(queries.every(x=>x.args[2] >= 1 && x.args[2] <= 5));
  assert.ok(queries.every(x=>x.sql.includes("updated_at<=datetime('now',?)") && x.args[3]==='-60 minutes'));
});

test('social engine prepares one distinct draft for all seven requested destinations', () => {
  const drafts = buildPlatformDrafts({
    id: 42, handle: 'geforce-rtx-example', title: 'Example GPU',
    category: 'Graphics Card', description: 'Catalog-listed description only.',
    image_url: 'https://cdn.example.test/gpu.jpg', available: 1,
    price_pkr: 999999, warranty: 'not verified'
  });
  assert.equal(SOCIAL_PLATFORMS.length, 7);
  assert.deepEqual(drafts.map(x => x.platform), ['facebook', 'instagram', 'x', 'threads', 'google_business', 'tiktok', 'youtube']);
  assert.equal(new Set(drafts.map(x => x.platform)).size, 7);
  for (const draft of drafts) {
    assert.match(draft.caption, /Example GPU/);
    assert.match([draft.caption, draft.description, draft.video_script].join(" "), /confirm availability, condition and final price|Confirm availability, condition and final price/i);
    assert.doesNotMatch(draft.caption, /999999|warranty|guaranteed in stock/i);
    if (draft.platform === 'x') assert.equal(draft.post_url, 'https://pakthai-tech-store.pages.dev/');
    else assert.match(draft.post_url, /^https:\/\/pakthai-tech-store\.pages\.dev\/products\//);
  }
  assert.equal(drafts.find(x => x.platform === 'tiktok').media_status, 'needs_video_asset');
  assert.equal(drafts.find(x => x.platform === 'youtube').media_status, 'needs_video_asset');
  assert.equal(drafts.find(x => x.platform === 'instagram').media_url, 'https://cdn.example.test/gpu.jpg');
  assert.ok(drafts.find(x => x.platform === 'x').caption.length <= 280);
  assert.ok(drafts.find(x => x.platform === 'threads').caption.length <= 500);
  assert.doesNotMatch(drafts.find(x => x.platform === 'facebook').caption, /Listed description:/);
});

test('social engine never invents product image URLs', () => {
  const drafts = buildPlatformDrafts({ title: 'RAM module', handle: '', image_url: 'javascript:alert(1)' });
  assert.equal(drafts.find(x => x.platform === 'instagram').media_url, '');
  assert.equal(drafts.find(x => x.platform === 'instagram').content_type, 'IMAGE');
  assert.equal(drafts.find(x => x.platform === 'instagram').media_status, 'needs_image_asset');
  assert.equal(drafts.find(x => x.platform === 'threads').post_url, 'https://pakthai-tech-store.pages.dev/');
});

test('social engine upgrades protocol-relative catalog images to HTTPS', () => {
  const drafts = buildPlatformDrafts({ title: 'Processor', handle: 'processor', image_url: '//cdn.shopify.com/files/processor.jpg?v=4' });
  assert.equal(drafts.find(x => x.platform === 'instagram').media_url, 'https://cdn.shopify.com/files/processor.jpg?v=4');
  assert.equal(drafts.find(x => x.platform === 'instagram').media_status, 'ready');
  assert.equal(drafts.find(x => x.platform === 'facebook').content_type, 'IMAGE');
  assert.equal(drafts.find(x => x.platform === 'facebook').media_status, 'ready');
});

test('Pakistan scheduling clock uses Asia/Karachi', () => {
  const parts = pakistanDateParts(new Date('2026-11-17T07:00:00.000Z'));
  assert.equal(parts.date, '2026-11-17');
  assert.equal(parts.hour, 12);
  assert.equal(parts.minute, 0);
});

test('Facebook organic schedule selects five spaced Pakistan-time slots only', () => {
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T07:50:00.000Z')), 1); // 12:50 PKT
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T09:50:00.000Z')), 2); // 14:50 PKT
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T15:50:00.000Z')), 5); // 20:50 PKT
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T08:50:00.000Z')), 1); // 13:50 PKT retry
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T07:40:00.000Z')), 0); // before slot
});

test('product-specific caption matches smartwatch product and uses its exact catalog image', () => {
  const product = {
    id: 3482,
    handle: 't800-ultra-smart-watch',
    title: 'T800 Ultra Smart Watch – Bluetooth Calling',
    category: 'SmartWatches',
    image_url: '//cdn.shopify.com/files/t800-watch.webp',
    available: 1
  };
  const drafts = buildPlatformDrafts(product);
  const facebook = drafts.find(x => x.platform === 'facebook');
  assert.match(facebook.caption, /Smartwatch spotlight/i);
  assert.match(facebook.caption, /T800 Ultra Smart Watch/);
  assert.doesNotMatch(facebook.caption, /Building or upgrading a PC/i);
  assert.equal(facebook.media_url, 'https://cdn.shopify.com/files/t800-watch.webp');
  assert.equal(facebook.media_status, 'ready');
});

test('GPU spotlight is product-relevant and no catalog media is substituted', () => {
  const drafts = buildPlatformDrafts({
    title: 'RTX graphics card',
    category: 'Graphics Card',
    image_url: 'https://cdn.example.test/rtx.jpg'
  });
  const facebook = drafts.find(x => x.platform === 'facebook');
  assert.match(facebook.caption, /Graphics card spotlight/i);
  assert.equal(facebook.media_url, 'https://cdn.example.test/rtx.jpg');
});

test('one-time Facebook repair edits only today published generic captions and verifies Graph response', async () => {
  const env={META_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64url')};
  const encrypted=await encryptMetaToken('test-page-token',env);
  const rows=[
    {id:610,platform_post_id:'fb-watch-1',caption:'Building or upgrading a PC? old caption',product_id:3482,title:'T800 Ultra Smart Watch – Bluetooth Calling',category:'SmartWatches',handle:'t800-ultra-smart-watch',image_url:'https://cdn.shopify.com/s/files/watch.webp',available:1},
    {id:617,platform_post_id:'fb-earbuds-1',caption:'Building or upgrading a PC? old caption',product_id:3483,title:'Air 31 TWS Transparent Earbuds',category:'Peripherals',handle:'air-31-tws-transparent-earbuds',image_url:'https://cdn.shopify.com/s/files/earbuds.webp',available:1}
  ];
  const expected=new Map(rows.map(row=>[row.platform_post_id,buildPlatformDrafts(row).find(x=>x.platform==='facebook').caption]));
  const writes=[];
  const connection={external_account_id:'page-id',token_ciphertext:encrypted.ciphertext,token_iv:encrypted.iv,granted_scopes:'pages_manage_posts'};
  const db={
    prepare(sql){
      let args=[];
      const statement={
        bind(...values){args=values;return statement;},
        async first(){if(sql.includes('SELECT value FROM settings'))return null;if(sql.includes('meta_social_connections'))return connection;return null;},
        async all(){if(sql.includes('FROM social_posts'))return {results:rows};return {results:[]};},
        async run(){writes.push({sql,args});return {meta:{changes:1}};}
      };
      return statement;
    }
  };
  env.DB=db;
  const calls=[];
  const fetchImpl=async(url,options={})=>{
    calls.push({url:String(url),method:options.method||'GET',body:options.body});
    const postId=new URL(url).pathname.split('/').pop();
    if(options.method==='POST')return new Response(JSON.stringify({success:true}),{status:200});
    return new Response(JSON.stringify({message:expected.get(postId)}),{status:200});
  };
  const result=await runFacebookCaptionRepair(env,new Date('2026-12-09T12:00:00.000Z'),fetchImpl);
  assert.equal(result.ok,true);
  assert.equal(result.repaired,2);
  assert.equal(result.failed,0);
  assert.equal(calls.length,4);
  assert.match(expected.get('fb-watch-1'),/Smartwatch spotlight/i);
  assert.match(expected.get('fb-earbuds-1'),/Audio accessory spotlight/i);
  assert.doesNotMatch(JSON.stringify(result),/test-page-token/);
  assert.equal(writes.filter(x=>x.sql.includes('SET caption=?')).length,2);
  assert.ok(writes.some(x=>x.sql.includes('INSERT INTO settings')&&x.args[1]==='complete'));
});

test('Facebook caption repair fails closed when the Page token lacks edit scope', async () => {
  const env={META_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64url')};
  const encrypted=await encryptMetaToken('test-page-token',env);
  const rows=[{id:610,platform_post_id:'fb-post',caption:'Building or upgrading a PC?',product_id:3482,title:'Smart Watch',category:'SmartWatches',handle:'smart-watch',image_url:'https://cdn.shopify.com/s/files/watch.webp',available:1}];
  env.DB={prepare(sql){let args=[];const s={bind(...v){args=v;return s;},async first(){if(sql.includes('SELECT value FROM settings'))return null;if(sql.includes('meta_social_connections'))return {token_ciphertext:encrypted.ciphertext,token_iv:encrypted.iv,granted_scopes:'pages_read_engagement'};return null;},async all(){return {results:rows};},async run(){return {meta:{changes:1}};}};return s;}};
  let called=0;
  const result=await runFacebookCaptionRepair(env,new Date('2026-12-09T12:00:00.000Z'),async()=>{called++;return new Response('{}');});
  assert.equal(result.pending,true);
  assert.equal(called,0);
});


test("scheduled social publishing retries each due slot until the next Pakistan-time slot begins", () => {
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T07:40:00.000Z")), 0); // 12:40 PKT
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T07:50:00.000Z")), 1); // 12:50 PKT
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T08:00:00.000Z")), 1); // 13:00 retry
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T09:40:00.000Z")), 1); // 14:40 last retry
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T09:50:00.000Z")), 2); // 14:50 next slot
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T15:50:00.000Z")), 5); // 20:50 final slot
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T16:00:00.000Z")), 5); // 21:00 final retry
  assert.equal(scheduledFacebookSlot(new Date("2026-12-10T17:00:00.000Z")), 0); // 22:00 outside schedule
});

test("social publish failures are separated into retryable, blocked and ambiguous outcomes", () => {
  assert.equal(socialPublishFailureStatus(new Error("HTTP 429 rate limit")), "draft");
  assert.equal(socialPublishFailureStatus(new Error("Media container is not ready yet")), "draft");
  assert.equal(socialPublishFailureStatus(new Error("(#3) Application does not have the capability to make this API call.")), "publish_blocked");
  assert.equal(socialPublishFailureStatus(new Error("HTTP 503 backend error")), "publish_unknown");
  const timeout = new Error("Request timed out");
  timeout.name = "TimeoutError";
  assert.equal(socialPublishFailureStatus(timeout), "publish_unknown");
});


test('YouTube builder dashboard status reflects authorization blockers', () => {
  assert.equal(youtubeVideoBuilderStatus(false, 'connected'), 'disabled');
  assert.equal(youtubeVideoBuilderStatus(true, 'not_connected'), 'waiting_for_connection');
  assert.equal(youtubeVideoBuilderStatus(true, 'reauthorization_required'), 'reauthorization_required');
  assert.equal(youtubeVideoBuilderStatus(true, 'connected'), 'ready');
});
