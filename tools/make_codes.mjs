/*
 * Rebuilds docs/codes.js.
 * Usage: node tools/make_codes.mjs <iso3166.lfrfid> <conduct.html> <tags.html> <registry.html>
 *   iso3166.lfrfid: applications/main/lfrfid/resources/lfrfid/assets/ in flipperzero-firmware
 *   conduct.html: https://www.icar.org/certifications/animal-identification-devices/code-of-conduct/
 *   tags.html: https://www.icar.org/certifications/animal-identification-devices/rfid-tags/
 *   registry.html: https://www.icar.org/icar-registry-of-rfid-devices-in-conformance-with-iso-11784-11785/
 * An earlier page wins when two pages name the same code.
 */
import { readFileSync, writeFileSync } from "node:fs";
const [iso, ...pages] = process.argv.slice(2).map((path) => readFileSync(path, "utf8"));

const countries = {};
for (const [, code, alpha2, name] of iso.matchAll(/^0(\d{3}): (\w{2}) \w{3} (.+?)\s*$/gm)) countries[code] = [alpha2, name];

const text = (html) => html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#8217;/g, "’").replace(/&nbsp;|\s+/g, " ").trim();
const makers = {};
for (const page of pages) for (const [row] of page.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
  const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => text(cell[1]));
  const at = cells.findIndex((cell) => /^\[?9\d\d\b/.test(cell));
  if (at < 1) continue;
  const code = cells[at].match(/9\d\d/)[0];
  if (code === "900" || code === "901") continue;
  const name = cells[at - 1].replace(/[.\s]*\(?\b(up to|formerly|previously|before|untill?)\b.*$/i, "").trim();
  if (/[a-z]/i.test(name)) makers[code] ??= name;
}
const sorted = Object.fromEntries(Object.entries(makers).sort());
writeFileSync(new URL("../docs/codes.js", import.meta.url),
  `globalThis.CHIP_COUNTRIES = ${JSON.stringify(countries)};\nglobalThis.CHIP_MAKERS = ${JSON.stringify(sorted, null, 1)};\n`);
console.log(Object.keys(countries).length, "countries,", Object.keys(sorted).length, "makers");
