(() => {
  const SIZES = { "FDX-B": 11, "FDX-A": 5 };
  const REGIONS = new Intl.DisplayNames("en", { type: "region" });
  const toBytes = (hex) => (hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16));

  /* ISO 11784 sends the lowest bit first, so every field is read back to front. */
  const field = (bytes, start, length) => {
    let value = 0;
    for (let i = length - 1; i >= 0; i--) {
      const at = start + i;
      value = value * 2 + ((bytes[at >> 3] >> (7 - (at & 7))) & 1);
    }
    return value;
  };
  const ones = (value) => value.toString(2).replaceAll("0", "").length;

  function temperature(bytes) {
    const extra = field(bytes, 64, 24), raw = extra & 0xff;
    if (extra & 0xe00 || ((extra >> 8) & 1) !== (ones(raw) + 1) % 2) return null;
    return (74 + raw * 0.2 - 32) / 1.8;
  }

  function issuer(code) {
    const key = String(code).padStart(3, "0");
    if (code === 999) return { kind: "test", label: "Issued by", name: "Test chip, not a real registration" };
    if (code === 900 || code === 901) return { kind: "maker", label: "Chip maker", name: "Shared code, used by several makers" };
    if (code >= 902) return { kind: "maker", label: "Chip maker", name: globalThis.CHIP_MAKERS[key] ?? `Unknown maker ${key}` };
    const country = globalThis.CHIP_COUNTRIES[key];
    return { kind: "country", label: "Country", name: country ? (REGIONS.of(country[0]) ?? country[1]) : `Unknown country ${key}` };
  }

  function decode(type, hex) {
    const data = hex.replace(/\s+/g, "").toUpperCase();
    if (!/^([0-9A-F]{2})+$/.test(data)) throw new Error("The chip data isn't valid hex.");
    const bytes = toBytes(data);
    if (SIZES[type] && bytes.length !== SIZES[type]) throw new Error(`${type} data should be ${SIZES[type]} bytes, and this has ${bytes.length}.`);
    const chip = { type, data, id: `${type}:${data}`, number: data, shown: data, animal: false, pet: false };

    if (type === "FDX-B") {
      const code = field(bytes, 38, 10);
      const country = String(code).padStart(3, "0"), national = String(field(bytes, 0, 38)).padStart(12, "0");
      return {
        ...chip, id: country + national, number: country + national,
        shown: `${country} ${national.replace(/(\d{4})(?=\d)/g, "$1 ")}`,
        pet: true, animal: field(bytes, 63, 1) === 1, code, issuer: issuer(code),
        retag: field(bytes, 60, 3), temperature: temperature(bytes),
      };
    }
    if (type === "FDX-A") {
      const number = bytes.map((byte) => (byte & 0x7f).toString(16).padStart(2, "0")).join("").toUpperCase();
      return { ...chip, id: `FDX-A:${number}`, number, shown: number, pet: true, animal: true, damaged: bytes.some((byte) => ones(byte) % 2 === 0) };
    }
    return chip;
  }

  /* Builds the data a plain animal chip with this number would send, so a later scan lands on the same entry. */
  function fromNumber(text) {
    const number = text.replace(/[\s.-]/g, "");
    if (!/^\d{15}$/.test(number)) throw new Error(/^\d*$/.test(number) ? `A chip number has 15 digits, and this has ${number.length}.` : "A chip number only has digits.");
    const country = Number(number.slice(0, 3)), national = Number(number.slice(3));
    if (!country || national >= 2 ** 38) throw new Error("No chip can have this number. Check it for a typo.");
    const bits = [...national.toString(2).padStart(38, "0")].reverse().concat([...country.toString(2).padStart(10, "0")].reverse()).join("").padEnd(63, "0") + "1";
    const data = bits.match(/.{8}/g).map((byte) => parseInt(byte, 2).toString(16).padStart(2, "0")).join("") + "000000";
    return { ...decode("FDX-B", data), manual: true };
  }

  function parseCli(text) {
    const hit = text.match(/^([A-Za-z][\w \-/.]*?) ((?:[0-9A-F]{2})+)\r?$/m);
    return hit && decode(hit[1], hit[2]);
  }

  function parseFile(text) {
    if (!/^Filetype: Flipper RFID key\s*$/m.test(text)) throw new Error("This isn't a Flipper 125 kHz RFID file.");
    const type = text.match(/^Key type: (.+?)\s*$/m)?.[1], data = text.match(/^Data: ([0-9A-Fa-f ]+?)\s*$/m)?.[1];
    if (!type || !data) throw new Error("The file has no chip data in it.");
    return decode(type, data);
  }

  globalThis.Chip = { decode, fromNumber, parseCli, parseFile };
})();
