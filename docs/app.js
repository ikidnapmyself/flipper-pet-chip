(() => {
  const $ = (id) => document.getElementById(id);
  const HINT = "Scanning. The Flipper's light is blue and its screen stays the same. Hold its back flat against the animal, between the shoulder blades, and move slowly.";
  const SLOW = "Still looking. Go slower, press lightly, and try the neck, shoulders and front legs. Chips can move.";
  const SAMPLE = { type: "FDX-B", data: "025A151904218001910000" };
  const store = ChipStore.createStore(localStorage);
  const link = "serial" in navigator ? ChipLink.createLink(navigator.serial, { onLost: () => { $("link").hidden = true; } }) : null;
  let current = null, photo = "", unsaved = false, busy = false, scanning = false;

  const say = (text, state = "idle") => { $("status").textContent = text; $("scan").dataset.state = state; };
  const make = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, className: className ?? "" });
  const facts = (target, rows) => target.replaceChildren(...rows.filter(([, value]) => value).map(([label, value, wide]) => {
    const box = make("div", "", wide ? "wide" : "");
    box.append(make("dt", label), make("dd", value));
    return box;
  }));

  function age(born) {
    const from = new Date(`${born}T00:00`), now = new Date();
    if (!born || Number.isNaN(+from) || from > now) return "";
    const months = (now.getFullYear() - from.getFullYear()) * 12 + now.getMonth() - from.getMonth() - (now.getDate() < from.getDate() ? 1 : 0);
    const [count, unit] = months < 24 ? [months, "month"] : [Math.floor(months / 12), "year"];
    return `${count} ${unit}${count === 1 ? "" : "s"}`;
  }

  function show(chip, focus = true) {
    current = chip;
    const animal = store.get(chip.id);
    $("kind").textContent = chip.pet ? (animal ? "Saved animal" : "Animal chip") : "Not a pet chip";
    $("who").textContent = animal?.name || (animal ? "No name yet" : chip.pet ? "New chip" : `${chip.type} tag`);
    $("photo").hidden = !animal?.photo;
    if (animal?.photo) $("photo").src = animal.photo; else $("photo").removeAttribute("src");
    $("photo").alt = animal?.name ? `Photo of ${animal.name}` : "Photo of this animal";
    $("number").textContent = chip.shown;
    $("edit").textContent = animal ? "Edit details" : "Add details";
    $("edit").hidden = !chip.pet;
    $("remove").hidden = !animal;
    $("form").hidden = true;
    $("lookup").hidden = !chip.pet;
    $("copied").textContent = "";
    $("chipnummer").href = `https://chipnummer.nl/${/^\d{15}$/.test(chip.number) ? `?number=${chip.number}` : ""}`;
    facts($("facts"), [
      ["Species", animal?.species], ["Breed", animal?.breed], ["Sex", animal?.sex], ["Age", age(animal?.born)], ["Born", animal?.born],
      ["Owner", animal?.owner], ["Phone", animal?.phone],
      [chip.issuer?.label, chip.issuer?.name],
      ["Chip temperature", chip.temperature == null ? "" : `${chip.temperature.toFixed(1)} °C`],
      ["Times rechipped", chip.retag ? String(chip.retag) : ""],
      ["Notes", animal?.notes, true],
    ]);
    $("warning").textContent = !chip.pet ? "This is a key fob or access card, so there are no animal details to show."
      : chip.damaged ? "Part of this number didn't check out. Scan again to be sure."
      : chip.issuer?.kind === "test" ? "Code 999 is for test chips. A registry won't know this number."
      : chip.type === "FDX-B" && !chip.animal ? "This chip isn't marked for animal use. Check the number before you rely on it." : "";
    facts($("raw"), [["Chip type", chip.type], ["Marked for animals", chip.type === "FDX-B" && !chip.manual ? (chip.animal ? "Yes" : "No") : ""], ["Raw data", chip.manual ? "None. The number was typed in by hand." : chip.data.replace(/(..)(?=.)/g, "$1 ")]]);
    $("result").hidden = false;
    if (focus) {
      $("result").focus({ preventScroll: true });
      $("result").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
    }
  }

  function card(animal, chip) {
    const item = document.createElement("li"), button = make("button", ""), text = make("div", "", "text");
    button.type = "button";
    if (animal.photo) button.append(Object.assign(new Image(), { src: animal.photo, alt: "" }));
    else {
      const blank = make("div", "", "blank");
      blank.append(document.querySelector(".logo svg").cloneNode(true));
      button.append(blank);
    }
    text.append(make("b", animal.name || "No name yet"), make("span", [animal.species, animal.breed].filter(Boolean).join(", ") || "No details yet"), make("span", chip.shown, "chip"));
    button.append(text);
    button.addEventListener("click", () => show(chip));
    item.append(button);
    return item;
  }

  function setPhoto(data) {
    photo = data;
    $("preview").hidden = $("photo-remove").hidden = !data;
    if (data) $("preview").src = data; else $("preview").removeAttribute("src");
    $("photo-label").textContent = data ? "Change photo" : "Add photo";
    $("photo-note").textContent = "";
  }

  /* Browser storage is about 5 MB, so photos are cropped square and shrunk before saving. */
  async function shrink(file) {
    const image = await createImageBitmap(file), side = Math.min(image.width, image.height), size = Math.min(side, 560);
    const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
    image.close();
    return canvas.toDataURL("image/jpeg", 0.8);
  }

  function listMine() {
    const all = store.all();
    $("mine").replaceChildren(...all.map(([, animal]) => card(animal, { ...Chip.decode(animal.type, animal.data), manual: animal.manual })));
    $("backup").hidden = !all.length;
    $("mine-note").textContent = all.length ? "Pick an animal to see, edit or remove it. The list is saved in this browser only, so download a backup to keep a copy. Open file loads it again."
      : "None yet. Load saved chips from the Flipper, scan one, or press Add by hand.";
  }

  function listFiles(files, source) {
    const chips = new Map();
    let failed = 0, others = 0;
    for (const { name, text } of files) {
      try {
        const chip = Chip.parseFile(text);
        if (chip.pet || files.length === 1) chips.set(chip.id, { chip, name: name.replace(/\.rfid$/i, "") }); else others++;
      } catch (error) {
        if (files.length === 1) throw error;
        failed++;
      }
    }
    const skipped = [others && `${others} that ${others === 1 ? "isn't a pet chip" : "aren't pet chips"}`, failed && `${failed} that couldn't be read`].filter(Boolean).join(" and ");
    if (!chips.size) throw new Error(files.length ? `No pet chips found ${source}. Skipped ${skipped}.` : `No saved chips found ${source}.`);
    const items = [...chips.values()], pets = items.filter(({ chip }) => chip.pet);
    const added = store.add(pets), known = pets.length - added;
    listMine();
    if (items.length === 1) show(items[0].chip);
    else $("mine-h").scrollIntoView({ block: "nearest" });
    say(!pets.length ? "This file isn't a pet chip."
      : [added && `Added ${added} ${added === 1 ? "animal" : "animals"} to your list.`, known && `${known} already in your list.`, skipped && `Skipped ${skipped}.`].filter(Boolean).join(" "), "found");
  }

  function setBusy(on) {
    busy = on;
    for (const id of ["saved", "file", "sample"]) $(id).disabled = on || (id === "saved" && !link);
    $("go").disabled = !link || (on && !scanning);
    $("go").textContent = scanning ? "Stop" : "Scan";
  }

  async function task(work) {
    if (busy) return;
    setBusy(true);
    try { await work(); } catch (error) {
      say(error.name === "NotFoundError" ? "No Flipper picked. Plug it in with USB and press Scan." : error.message, "error");
    } finally { scanning = false; setBusy(false); }
  }

  async function connect() {
    if (!link.connected) say("Connecting to the Flipper...");
    await link.connect();
    $("link").hidden = false;
  }

  $("go").addEventListener("click", () => {
    if (scanning) { $("go").disabled = true; link.stop().catch(() => {}); return; }
    task(async () => {
      await connect();
      scanning = true;
      setBusy(true);
      say("Starting the reader...");
      let slow;
      try {
        const chip = await link.scan(() => {
          say(HINT, "scanning");
          slow = setTimeout(() => say(SLOW, "scanning"), 15000);
        });
        if (!chip) return say("Stopped. Press Scan to try again.");
        say(chip.pet ? "Got it. You can scan the next one." : "Found a tag, but it isn't a pet chip.", "found");
        show(chip);
      } finally { clearTimeout(slow); }
    });
  });

  $("saved").addEventListener("click", () => task(async () => {
    await connect();
    say("Looking for saved chips...");
    listFiles(await link.loadSaved((i, total) => say(`Reading file ${i} of ${total}...`)), "on the Flipper");
  }));

  $("file").addEventListener("change", () => task(async () => {
    const picked = [...$("file").files];
    $("file").value = "";
    const files = await Promise.all(picked.map(async (file) => ({ name: file.name, text: await file.text() })));
    const backups = files.filter(({ name }) => /\.json$/i.test(name)), chips = files.filter(({ name }) => !/\.json$/i.test(name));
    let restored = 0;
    for (const { text } of backups) {
      try { restored += store.restore(text); } catch (error) { throw error instanceof SyntaxError ? new Error("This isn't a Chip Reader backup.") : error; }
    }
    if (backups.length) { listMine(); say(`Loaded ${restored} ${restored === 1 ? "animal" : "animals"} from the backup.`, "found"); }
    if (chips.length) listFiles(chips, chips.length === 1 ? "in the file" : "in the files");
  }));

  $("sample").addEventListener("click", () => { say("This is a made-up chip.", "found"); show(Chip.decode(SAMPLE.type, SAMPLE.data)); });

  function editDetails() {
    const animal = store.get(current.id);
    for (const name of ChipStore.FIELDS) $("form").elements[name].value = animal?.[name] ?? "";
    setPhoto(animal?.photo ?? "");
    unsaved = false;
    $("form").hidden = false;
    $("edit").hidden = true;
    $("form").elements.name.focus();
  }
  $("edit").addEventListener("click", editDetails);
  function toggleManual(open) {
    $("manual").hidden = !open;
    $("manual-number").value = $("manual-error").textContent = "";
    if (open) $("manual-number").focus();
  }
  $("add").addEventListener("click", () => toggleManual($("manual").hidden));
  $("manual-cancel").addEventListener("click", () => { toggleManual(false); $("add").focus(); });
  $("manual-number").addEventListener("input", () => { $("manual-error").textContent = ""; });
  $("manual").addEventListener("submit", (event) => {
    event.preventDefault();
    let chip;
    try { chip = Chip.fromNumber($("manual-number").value); } catch (error) {
      $("manual-error").textContent = error.message;
      return $("manual-number").focus();
    }
    const known = store.get(chip.id);
    toggleManual(false);
    show(known ? { ...Chip.decode(known.type, known.data), manual: known.manual } : chip);
    if (known) return say("This chip is already in your list.", "found");
    editDetails();
  });

  $("photo-file").addEventListener("change", async () => {
    const [file] = $("photo-file").files, target = current;
    $("photo-file").value = "";
    if (!file) return;
    try {
      const data = await shrink(file);
      if (current === target) { setPhoto(data); unsaved = true; }
    } catch { $("photo-note").textContent = "Can't open this photo. Use a JPEG, PNG or WebP."; }
  });
  $("photo-remove").addEventListener("click", () => { setPhoto(""); unsaved = true; });
  $("form").addEventListener("input", (event) => { if (event.target !== $("photo-file")) unsaved = true; });
  $("cancel").addEventListener("click", () => { $("form").hidden = true; $("edit").hidden = false; $("edit").focus(); });
  $("form").addEventListener("submit", (event) => {
    event.preventDefault();
    try { store.save(current, { ...Object.fromEntries(new FormData($("form"))), photo }); } catch { return say("Couldn't save. This browser is blocking storage, or it's full. Try removing a photo.", "error"); }
    listMine();
    show(current);
  });
  $("close").addEventListener("click", () => {
    if (!$("form").hidden && unsaved && !confirm("Close without saving your changes?")) return;
    const place = store.all().findIndex(([id]) => id === current.id);
    current = null;
    $("form").hidden = $("result").hidden = true;
    (place < 0 ? $("go") : $("mine").children[place].firstChild).focus();
  });
  $("remove").addEventListener("click", () => {
    if (!confirm("Remove this animal from your list? The chip and any file on the Flipper stay as they are.")) return;
    store.remove(current.id);
    listMine();
    show(current);
  });

  async function copy() {
    try { await navigator.clipboard.writeText(current.number); $("copied").textContent = "Number copied."; }
    catch { $("copied").textContent = `Couldn't copy. The number is ${current.number}.`; }
  }
  $("registries").addEventListener("click", (event) => { if (event.target.closest("a, button")) copy(); });

  $("backup").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([store.backup()], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "chip-reader-backup.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  addEventListener("pagehide", () => link?.abandon());
  listMine();
  setBusy(false);
  if (!link) say("Scanning needs Chrome, Edge or Brave on a computer. You can still open files here.");
})();
