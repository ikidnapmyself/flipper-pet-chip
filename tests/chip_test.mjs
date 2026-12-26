import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode } from "./encode.mjs";
for (const name of ["codes", "chip", "store"]) await import(`../docs/${name}.js`);
const { decode, parseCli, parseFile } = globalThis.Chip;

const data = encode({ country: 528, national: 140000123456n, fahrenheit: 101.4, retag: 5 });
const chip = parseCli(`rfid read ask\r\nReading RFID...\r\nPress Ctrl+C to abort\r\nFDX-B ${data}\r\nID: 528-140000123456\r\nReading stopped\r\n\r\n>: `);
assert.equal(chip.number, "528140000123456");
assert.equal(chip.shown, "528 1400 0012 3456");
assert.equal(chip.issuer.name, "Netherlands");
assert.equal(chip.retag, 5);
assert.ok(chip.animal && Math.abs(chip.temperature - 38.56) < 0.01);

const plain = decode("FDX-B", encode({ country: 981, national: 7n, animal: 0 }));
assert.equal(plain.number, "981000000000007");
assert.equal(plain.temperature, null);
assert.equal(plain.animal, false);
assert.equal(plain.issuer.name, "Datamars SA");
assert.equal(decode("FDX-B", encode({ country: 999, national: 2n ** 38n - 1n })).number, "999274877906943");

assert.equal(parseFile(`Filetype: Flipper RFID key\nVersion: 1\nKey type: FDX-B\nData: ${data.replace(/(..)(?=.)/g, "$1 ")}\n`).id, chip.id);
assert.throws(() => parseFile("Filetype: Flipper NFC device\n"), /125 kHz/);
assert.throws(() => decode("FDX-B", "0011"), /11 bytes/);
assert.equal(parseCli("rfid read ask\r\nReading RFID...\r\nReading stopped\r\n\r\n>: "), null);
assert.equal(parseCli("x\r\nHID H10301 01ABCD\r\n").type, "HID H10301");
assert.equal(decode("EM4100", "0102030405").pet, false);
assert.equal(decode("FDX-A", "80B0325476").damaged, false);
assert.equal(decode("FDX-A", "80B0325476").number, "0030325476");
assert.equal(decode("FDX-A", "00B0325476").damaged, true);

const { fromNumber } = globalThis.Chip;
assert.equal(fromNumber("528 1400-0012.3456").data, encode({ country: 528, national: 140000123456n }));
assert.equal(fromNumber("528140000123456").id, chip.id);
for (let i = 0; i < 5000; i++) {
  const country = 1 + Math.floor(Math.random() * 999), national = Math.floor(Math.random() * 2 ** 38);
  const number = String(country).padStart(3, "0") + String(national).padStart(12, "0");
  assert.equal(fromNumber(number).number, number);
}
for (const bad of ["", "52814000012345", "5281400001234567", "52814000012345a", "528274877906944", "000000000000001"]) assert.throws(() => fromNumber(bad), bad);

const memory = new Map(), storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
const store = globalThis.ChipStore.createStore(storage);
store.save(chip, { name: "Pamuk", species: "Cat", junk: "x" });
store.save(fromNumber("981000000000007"), { name: "Typed" });
assert.equal(store.get("981000000000007").manual, true);
assert.equal(store.get(chip.id).manual, false);
store.remove("981000000000007");
const backup = store.backup();
assert.ok(!backup.includes("junk"));
assert.equal(JSON.parse(backup).animals[0].chip, "528140000123456");
const photo = "data:image/jpeg;base64,/9j/4AAQ";
store.save(plain, { name: "Rex", photo });
assert.equal(JSON.parse(store.backup()).animals[1].photo, photo);
store.save(plain, { name: "Rex", photo: "https://example.com/x.jpg" });
assert.equal(store.get(plain.id).photo, "");
store.remove(plain.id);
assert.equal(globalThis.ChipStore.createStore(storage).get(chip.id).name, "Pamuk");
assert.equal(store.restore(backup), 0);
store.remove(chip.id);
assert.equal(store.all().length, 0);
assert.equal(store.restore(backup), 1);
assert.equal(store.add([{ chip, name: "file" }, { chip: plain, name: "Neighbour dog" }]), 1);
assert.equal(store.get(chip.id).name, "Pamuk");
assert.deepEqual(store.all().map(([, animal]) => animal.name), ["Neighbour dog", "Pamuk"]);
store.remove(chip.id);
store.add([{ chip, name: "file" }]);
assert.equal(store.get(chip.id).name, "file");
assert.equal(store.restore(backup), 1);
assert.equal(store.get(chip.id).species, "Cat");
store.save(plain, {});
store.add([{ chip: plain, name: "from file" }]);
assert.equal(store.get(plain.id).name, "from file");
assert.throws(() => store.restore("{}"), /backup/);
assert.equal(store.restore('{"animals":[null,{"type":"FDX-B","data":"zz"}]}'), 0);

const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8"), app = readFileSync(new URL("../docs/app.js", import.meta.url), "utf8");
for (const [, id] of app.matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(html.includes(`id="${id}"`), id);
console.log("chip ok");
