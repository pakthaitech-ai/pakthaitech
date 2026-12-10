const SPEC_LABELS = new Map([
  ["processor", "Processor"], ["cpu", "Processor"], ["gpu", "GPU"], ["graphics", "Graphics"],
  ["graphics card", "Graphics"], ["memory", "Memory"], ["ram", "RAM"], ["vram", "Video memory"],
  ["video memory", "Video memory"], ["memory interface", "Memory interface"], ["memory bus", "Memory interface"],
  ["memory type", "Memory type"], ["storage", "Storage"], ["capacity", "Capacity"], ["socket", "Socket"],
  ["chipset", "Chipset"], ["form factor", "Form factor"], ["interface", "Interface"], ["pcie", "PCIe"],
  ["memory slots", "Memory slots"], ["max memory", "Maximum memory"], ["core clock", "Core clock"],
  ["boost clock", "Boost clock"], ["memory clock", "Memory clock"], ["power", "Power"],
  ["power consumption", "Power consumption"], ["tdp", "TDP"], ["cooling", "Cooling"],
  ["display", "Display"], ["display size", "Display size"], ["resolution", "Resolution"],
  ["refresh rate", "Refresh rate"], ["panel", "Panel"], ["ports", "Ports"],
  ["connectivity", "Connectivity"], ["wi-fi", "Wi-Fi"], ["wifi", "Wi-Fi"], ["bluetooth", "Bluetooth"],
  ["operating system", "Operating system"], ["os", "Operating system"], ["battery", "Battery"],
  ["weight", "Weight"], ["dimensions", "Dimensions"], ["motherboard", "Motherboard"],
  ["cpu cooler", "CPU cooler"], ["psu", "Power supply"], ["power supply", "Power supply"],
  ["video outputs", "Video outputs"], ["expansion slots", "Expansion slots"],
  ["sata ports", "SATA ports"], ["m.2 slots", "M.2 slots"], ["network", "Network"],
  ["audio", "Audio"], ["part number", "Part number"], ["brand and model", "Model"]
]);

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
      const point = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    });
}

function plainText(html) {
  return decodeEntities(String(html || "")
    .replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " "))
    .replace(/sakoonsay(?:\s+gaming\s+store)?/gi, "PakThai Tech")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extract only explicitly labelled, technical facts from source product-list bullets.
 * Commercial claims (condition, warranty, price, quantity, stock) are intentionally excluded.
 */
export function extractCatalogSpecifications(descriptionHtml, limit = 24) {
  const html = String(descriptionHtml || "");
  if (!html || !html.includes("<")) return [];
  const specs = [];
  const seen = new Set();
  const items = html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi);
  for (const item of items) {
    const fragment = item[1];
    const strong = fragment.match(/<strong\b[^>]*>([\s\S]*?)<\/strong\s*>\s*:?\s*([\s\S]*)/i);
    const text = plainText(fragment);
    let rawLabel = "";
    let value = "";
    if (strong) {
      rawLabel = plainText(strong[1]).replace(/:$/, "").trim();
      value = plainText(strong[2]);
    } else {
      const colon = text.match(/^([^:]{2,36}):\s*(.{2,180})$/);
      if (colon) { rawLabel = colon[1].trim(); value = colon[2].trim(); }
    }
    const key = rawLabel.toLowerCase().replace(/\s+/g, " ").trim();
    const label = SPEC_LABELS.get(key);
    value = value.replace(/\s*[—–-]\s*(?:PKR|Rs\.?)\s*[\d,]+(?:\.\d+)?\s*$/i, "");
    value = value.replace(/\((?:used|new|refurbished|system[- ]pulled)[^)]*\)/gi, " ");
    value = value.replace(/\b(?:used|system[- ]pulled|refurbished)\b/gi, " ");
    value = value.replace(/\s+/g, " ").trim().slice(0, 180);
    if (!label || !value || /https?:\/\//i.test(value) || /\b(?:PKR|Rs\.?\s*\d|\d+\s*(?:pcs?|units?)|warranty|condition|stock|quantity|qty)\b/i.test(value)) continue;
    const signature = label.toLowerCase() + "|" + value.toLowerCase();
    if (seen.has(signature)) continue;
    seen.add(signature);
    specs.push({ label, value });
    if (specs.length >= Math.max(1, Math.min(40, Number(limit) || 24))) break;
  }
  return specs;
}
