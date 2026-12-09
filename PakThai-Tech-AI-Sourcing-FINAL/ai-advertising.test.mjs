import test from 'node:test';
import assert from 'node:assert/strict';
import { AD_PLATFORMS, buildAdCampaignDraft } from './src/ai-advertising.js';

test('advertising engine builds four platform-specific store campaign drafts', () => {
  assert.deepEqual(AD_PLATFORMS.map(p => p.key), ['facebook', 'instagram', 'tiktok', 'youtube']);
  const product = {
    id: 7, handle: 'budget-gaming-pc', title: 'Budget Gaming PC',
    category: 'Gaming Desktop', description: 'Catalog-listed product description',
    image_url: 'https://cdn.example.test/pc.jpg', price_pkr: 100000,
    available: 1, warranty: 'unverified'
  };
  for (const platform of AD_PLATFORMS) {
    const draft = buildAdCampaignDraft(product, platform.key);
    assert.equal(draft.platform, platform.key);
    assert.equal(draft.objective, 'sales');
    assert.equal(draft.status, 'draft');
    assert.equal(draft.daily_budget_pkr, null);
    assert.equal(draft.lifetime_budget_pkr, null);
    assert.match(draft.primary_text, /Budget Gaming PC/);
    assert.match(draft.destination_url, /^https:\/\/pakthai-tech-store\.pages\.dev\/products\//);
    assert.doesNotMatch(draft.primary_text, /100000|warranty|guaranteed|discount/i);
  }
  assert.equal(buildAdCampaignDraft(product, 'tiktok').media_status, 'needs_video_asset');
  assert.equal(buildAdCampaignDraft(product, 'youtube').media_status, 'needs_video_asset');
  assert.equal(buildAdCampaignDraft(product, 'instagram').media_status, 'image_ready');
});

test('advertising engine never invents image URLs and marks missing creative assets', () => {
  const product = { title: 'Used RAM', handle: '', image_url: 'javascript:alert(1)' };
  const instagram = buildAdCampaignDraft(product, 'instagram');
  assert.equal(instagram.media_url, '');
  assert.equal(instagram.media_status, 'needs_image_asset');
  assert.equal(instagram.destination_url, 'https://pakthai-tech-store.pages.dev/');
});
