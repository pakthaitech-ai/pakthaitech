import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCIAL_PLATFORMS, buildPlatformDrafts, pakistanDateParts, scheduledFacebookSlot } from './src/social-publishing.js';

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
  assert.equal(scheduledFacebookSlot(new Date('2026-12-05T08:50:00.000Z')), 0); // 13:50 PKT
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
