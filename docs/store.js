(() => {
  const KEY = "chip-reader.animals";
  const FIELDS = ["name", "species", "breed", "sex", "born", "owner", "phone", "notes"];

  const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/, PHOTO_LIMIT = 400000;

  function clean(entry) {
    if (!entry || typeof entry !== "object" || typeof entry.type !== "string" || typeof entry.data !== "string") return null;
    let chip;
    try { chip = Chip.decode(entry.type, entry.data); } catch { return null; }
    const out = { type: chip.type, data: chip.data, updated: Number(entry.updated) || 0, manual: entry.manual === true };
    for (const name of FIELDS) out[name] = typeof entry[name] === "string" ? entry[name].slice(0, 2000) : "";
    out.photo = typeof entry.photo === "string" && entry.photo.length < PHOTO_LIMIT && PHOTO.test(entry.photo) ? entry.photo : "";
    return [chip.id, out];
  }

  const collect = (list) => new Map(list.map(clean).filter(Boolean));

  function createStore(storage) {
    let animals = new Map();
    try { animals = collect(JSON.parse(storage.getItem(KEY)) ?? []); } catch {}
    const commit = (next) => { storage.setItem(KEY, JSON.stringify([...next.values()])); animals = next; };

    return {
      get: (id) => animals.get(id),
      all: () => [...animals].sort((a, b) => (a[1].name || "\uffff").localeCompare(b[1].name || "\uffff")),
      save(chip, details) {
        const [id, entry] = clean({ ...details, type: chip.type, data: chip.data, manual: chip.manual, updated: Date.now() });
        commit(new Map(animals).set(id, entry));
      },
      /* Entries from files keep updated at 0, so a backup with real details always wins over them. */
      add(items) {
        const next = new Map(animals);
        let count = 0;
        for (const { chip, name } of items) {
          const old = next.get(chip.id);
          if (!old) { next.set(...clean({ type: chip.type, data: chip.data, name })); count++; }
          else if (!old.name) next.set(chip.id, { ...old, name });
        }
        commit(next);
        return count;
      },
      remove(id) { const next = new Map(animals); next.delete(id); commit(next); },
      backup: () => JSON.stringify({ app: "chip-reader", animals: [...animals.values()].map((entry) => ({ chip: Chip.decode(entry.type, entry.data).number, ...entry })) }, null, 2),
      restore(text) {
        const list = JSON.parse(text)?.animals;
        if (!Array.isArray(list)) throw new Error("This isn't a Chip Reader backup.");
        const next = new Map(animals);
        let count = 0;
        for (const [id, entry] of collect(list)) if (!(next.get(id)?.updated >= entry.updated)) { next.set(id, entry); count++; }
        commit(next);
        return count;
      },
    };
  }

  globalThis.ChipStore = { createStore, FIELDS };
})();
