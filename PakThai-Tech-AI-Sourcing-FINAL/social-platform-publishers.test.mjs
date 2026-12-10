import test from 'node:test';
import assert from 'node:assert/strict';
import { publishInstagramImage, publishThreadsText, instagramImageProxyUrl, handleSocialImageProxy } from './src/social-platform-publishers.js';

function fakeFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET', body: options.body });
    const item = responses.shift();
    if (!item) throw new Error('Unexpected extra provider request');
    return new Response(JSON.stringify(item), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetchImpl, calls };
}

test('Instagram publisher uses exact public catalog JPEG and verified two-step publish', async () => {
  const mock = fakeFetch([{id:'container-1'},{status_code:'FINISHED'},{id:'media-1'},{permalink:'https://www.instagram.com/p/example/'}]);
  const result = await publishInstagramImage({fetchImpl:mock.fetchImpl,accountId:'ig-account',accessToken:'never-log-token',imageUrl:'https://cdn.shopify.com/s/files/product.jpg?v=1',caption:'Catalog product'});
  assert.deepEqual(result,{id:'media-1',permalink:'https://www.instagram.com/p/example/'});
  assert.equal(mock.calls.length,4);
  assert.match(mock.calls[0].url,/\/ig-account\/media$/);
  assert.equal(new URLSearchParams(mock.calls[0].body).get('image_url'),'https://cdn.shopify.com/s/files/product.jpg?v=1');
  assert.equal(new URLSearchParams(mock.calls[0].body).get('media_type'),null);
  assert.match(mock.calls[2].url,/\/ig-account\/media_publish$/);
});

test('Instagram publisher refuses non-catalog hosts and non-JPEG media before network', async () => {
  const mock = fakeFetch([]);
  await assert.rejects(publishInstagramImage({fetchImpl:mock.fetchImpl,accountId:'1',accessToken:'t',imageUrl:'https://example.test/product.webp',caption:'test'}),/guarded PakThai Shopify-image JPEG/);
  assert.equal(mock.calls.length,0);
});

test('Threads publisher creates container, waits for ready, then publishes and records permalink', async () => {
  const mock = fakeFetch([{id:'thread-container'},{status:'FINISHED'},{id:'thread-post'},{permalink:'https://www.threads.net/@pakthai.tech/post/abc'}]);
  const result = await publishThreadsText({fetchImpl:mock.fetchImpl,accountId:'threads-user',accessToken:'never-log-token',text:'PakThai catalog product'});
  assert.deepEqual(result,{id:'thread-post',permalink:'https://www.threads.net/@pakthai.tech/post/abc'});
  assert.equal(mock.calls.length,4);
  assert.match(mock.calls[0].url,/\/threads-user\/threads$/);
  assert.equal(new URLSearchParams(mock.calls[0].body).get('media_type'),'TEXT');
  assert.match(mock.calls[2].url,/\/threads-user\/threads_publish$/);
});

test('Threads publisher enforces provider text limit before sending', async () => {
  const mock = fakeFetch([]);
  await assert.rejects(publishThreadsText({fetchImpl:mock.fetchImpl,accountId:'1',accessToken:'t',text:'x'.repeat(501)}),/500-character/);
  assert.equal(mock.calls.length,0);
});

test('publishers fail closed when a media container reports ERROR', async () => {
  const mock = fakeFetch([{id:'bad-container'},{status_code:'ERROR'}]);
  await assert.rejects(publishInstagramImage({fetchImpl:mock.fetchImpl,accountId:'1',accessToken:'t',imageUrl:'https://cdn.shopify.com/s/files/product.jpg',caption:'Product'}),/status: ERROR/);
  assert.equal(mock.calls.length,2);
});

test('WebP catalog media maps only to the guarded public JPEG transformation URL', () => {
  const source='https://cdn.shopify.com/s/files/1/123/files/item.webp?v=7';
  const url=instagramImageProxyUrl(source);
  assert.match(url,/pakthai-ai-sourcing\.pakthaitech\.workers\.dev\/social-media-image/);
  assert.equal(new URL(url).searchParams.get('url'),source);
  const jpegUrl=instagramImageProxyUrl('https://cdn.shopify.com/s/files/1/123/files/item.jpg?v=7');
  assert.match(jpegUrl,/pakthai-ai-sourcing\.pakthaitech\.workers\.dev\/social-media-image/);
  assert.equal(new URL(jpegUrl).searchParams.get('url'),'https://cdn.shopify.com/s/files/1/123/files/item.jpg?v=7');
  assert.throws(()=>instagramImageProxyUrl('https://evil.example/item.webp'),/Shopify catalog image/);
});

test('public image proxy returns JPEG and applies bounded Cloudflare transform', async () => {
  const source='https://cdn.shopify.com/s/files/1/123/files/item.webp?v=7';
  const request=new Request('https://pakthai-ai-sourcing.pakthaitech.workers.dev/social-media-image?url='+encodeURIComponent(source));
  let options;
  const response=await handleSocialImageProxy(request,async (url,opts)=>{
    assert.equal(url,source);
    options=opts;
    return new Response(new Uint8Array([1,2,3]),{status:200,headers:{'content-type':'image/jpeg'}});
  });
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/jpeg');
  assert.match(response.headers.get('cache-control'),/s-maxage/);
  assert.equal(options.cf.image.format,'jpeg');
  assert.equal(options.cf.image.width,1200);
  assert.equal((await response.arrayBuffer()).byteLength,3);
});

test('public image proxy rejects non-Shopify origins and non-JPEG transform results', async () => {
  let calls=0;
  const badSource=new Request('https://pakthai-ai-sourcing.pakthaitech.workers.dev/social-media-image?url='+encodeURIComponent('https://evil.example/image.jpg'));
  const denied=await handleSocialImageProxy(badSource,async()=>{calls++;return new Response('');});
  assert.equal(denied.status,403);
  assert.equal(calls,0);
  const source='https://cdn.shopify.com/s/files/1/123/files/item.webp';
  const request=new Request('https://pakthai-ai-sourcing.pakthaitech.workers.dev/social-media-image?url='+encodeURIComponent(source));
  const notJpeg=await handleSocialImageProxy(request,async()=>new Response('webp',{status:200,headers:{'content-type':'image/webp'}}));
  assert.equal(notJpeg.status,502);
});

