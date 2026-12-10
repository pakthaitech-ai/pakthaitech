import test from "node:test";
import assert from "node:assert/strict";
import { extractCatalogSpecifications } from "./src/catalog-specs.js";

test("extracts only explicit technical labels from catalog HTML", () => {
  const html = '<ul><li><strong>Processor:</strong> AMD Ryzen 7 5800X</li><li><strong>Memory:</strong> 32GB DDR4</li><li><strong>GPU:</strong> NVIDIA RTX 3080 10GB</li><li><strong>Condition:</strong> Used</li><li><strong>Price:</strong> Rs. 150,000</li></ul>';
  assert.deepEqual(extractCatalogSpecifications(html), [
    { label: "Processor", value: "AMD Ryzen 7 5800X" },
    { label: "Memory", value: "32GB DDR4" },
    { label: "GPU", value: "NVIDIA RTX 3080 10GB" }
  ]);
});

test("decodes entities and accepts plain colon-labelled list items", () => {
  const html = '<ul><li>Socket: AMD AM4</li><li>Memory interface: 192-bit</li><li>Display: 15.6-inch Full HD IPS</li></ul>';
  assert.deepEqual(extractCatalogSpecifications(html), [
    { label: "Socket", value: "AMD AM4" },
    { label: "Memory interface", value: "192-bit" },
    { label: "Display", value: "15.6-inch Full HD IPS" }
  ]);
});

test("source-store branding is normalized before specs reach the PakThai storefront", () => {
  assert.deepEqual(extractCatalogSpecifications('<ul><li><strong>Brand and model:</strong> SakoonSay Gaming Store Edition X</li></ul>'), [
    { label: "Model", value: "PakThai Tech Edition X" }
  ]);
});

test("does not infer specs from paragraphs, titles, or unlabelled bullets", () => {
  assert.deepEqual(extractCatalogSpecifications('<p>RTX 3080, 10GB GDDR6X, PCIe 4.0</p><ul><li>10GB GDDR6X, 320-bit</li></ul>'), []);
});

test("removes condition notes and appended retail prices from technical values", () => {
  const html = '<ul><li><strong>Graphics:</strong> Dell OEM AMD Radeon RX 550 4GB GDDR5 128-bit (Used) — Rs. 11,500</li></ul>';
  assert.deepEqual(extractCatalogSpecifications(html), [
    { label: "Graphics", value: "Dell OEM AMD Radeon RX 550 4GB GDDR5 128-bit" }
  ]);
});

test("strips embedded active markup and ignores commercial or URL values", () => {
  const html = '<ul><li><strong>Processor:</strong> AMD Ryzen 5 3600 <img src=x onerror=alert(1)></li><li><strong>Part number:</strong> ABC-123</li><li><strong>Power:</strong> See https://example.com/spec</li></ul>';
  assert.deepEqual(extractCatalogSpecifications(html), [
    { label: "Processor", value: "AMD Ryzen 5 3600" },
    { label: "Part number", value: "ABC-123" }
  ]);
});
