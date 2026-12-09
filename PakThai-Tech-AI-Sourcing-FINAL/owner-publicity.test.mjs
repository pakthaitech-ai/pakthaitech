import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER_PUBLICITY_CHANNELS, buildOwnerPublicityPosts } from './src/owner-publicity.js';

test('owner publicity campaign targets only the four requested channels', () => {
  assert.deepEqual(OWNER_PUBLICITY_CHANNELS.map(x => x.key), ['facebook','instagram','tiktok','youtube']);
  const posts = buildOwnerPublicityPosts();
  assert.equal(posts.length, 4);
  assert.deepEqual(posts.map(x => x.platform), ['facebook','instagram','tiktok','youtube']);
  for (const post of posts) {
    assert.equal(post.status, 'draft');
    assert.match(post.destination_url, /^https:\/\/pakthai-ai-sourcing\.pakthaitech\.workers\.dev\//);
    assert.match(post.caption, /PakThai|sourcing/i);
    assert.doesNotMatch(post.caption, /guaranteed buyer|guaranteed supplier|guaranteed deal/i);
  }
});

test('TikTok and YouTube require real video assets and hide private data in script guidance', () => {
  const posts = buildOwnerPublicityPosts();
  assert.equal(posts.find(x => x.platform === 'tiktok').media_status, 'needs_vertical_video');
  assert.equal(posts.find(x => x.platform === 'youtube').media_status, 'needs_short_video');
  assert.match(posts.find(x => x.platform === 'tiktok').video_script, /hidden/i);
  assert.match(posts.find(x => x.platform === 'youtube').video_script, /Hide names, emails, phone numbers/i);
});
