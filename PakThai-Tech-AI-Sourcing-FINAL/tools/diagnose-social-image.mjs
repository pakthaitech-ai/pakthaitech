const source = "https://cdn.shopify.com/s/files/1/0647/5196/0117/files/amd-ryzen-5-1600-processor.webp?v=1727879901";
const url = "https://pakthai-ai-sourcing.pakthaitech.workers.dev/social-media-image?url=" + encodeURIComponent(source);
const response = await fetch(url);
console.log("status", response.status, "content-type", response.headers.get("content-type"));
console.log((await response.text()).slice(0,350));