(() => {
  const FLIPPER = { usbVendorId: 0x0483, usbProductId: 0x5740 };
  const FOLDER = "/ext/lfrfid";
  const CTRL_C = "\x03";
  const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
  const PROMPT = /\n>: ?$/;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function createLink(serial, { onLost = () => {}, settleMs = 200, answerMs = 6000 } = {}) {
    let port = null, reader = null, writer = null, raw = "", lastData = 0, pump = null, stopping = false, reading = false;
    const text = () => raw.replace(ANSI, "");
    const write = (data) => writer.write(new TextEncoder().encode(data));

    async function readLoop() {
      const decoder = new TextDecoder();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          raw += decoder.decode(value, { stream: true });
          lastData = Date.now();
        }
      } catch {}
      const lost = port;
      port = null;
      reader.releaseLock();
      writer.releaseLock();
      await lost.close().catch(() => {});
      onLost();
    }

    async function prompt(ms, quiet = 0, onText = () => {}) {
      const end = Date.now() + ms;
      while (!PROMPT.test(text()) || Date.now() - lastData < quiet) {
        if (!port) throw new Error("The Flipper was unplugged.");
        if (Date.now() > end) throw new Error("The Flipper didn't answer. Unplug it, plug it back in and try again.");
        onText(text());
        await sleep(20);
      }
      return text();
    }

    async function run(command, ms = answerMs, onText) {
      raw = "";
      await write(`${command}\r`);
      const answer = await prompt(ms, 0, onText);
      if (/while an application is open/.test(answer)) throw new Error("An app is open on the Flipper. Press Back until you see the dolphin, then try again.");
      return answer;
    }

    async function connect() {
      if (port) return;
      await pump;
      const known = (await serial.getPorts()).filter((item) => {
        const info = item.getInfo();
        return info.usbVendorId === FLIPPER.usbVendorId && info.usbProductId === FLIPPER.usbProductId && item.connected !== false;
      });
      const picked = known.length === 1 ? known[0] : await serial.requestPort({ filters: [FLIPPER] });
      try {
        await picked.open({ baudRate: 230400 });
      } catch {
        throw new Error("Can't open the Flipper. Close qFlipper and any other tab or terminal using it, then try again.");
      }
      port = picked;
      raw = "";
      reader = port.readable.getReader();
      writer = port.writable.getWriter();
      pump = readLoop();
      try {
        await port.setSignals({ dataTerminalReady: true });
        await write(`${CTRL_C}\r`);
        await prompt(answerMs, settleMs);
      } catch (error) {
        await disconnect();
        throw error;
      }
    }

    async function disconnect() {
      await reader?.cancel().catch(() => {});
      await pump;
    }

    /* rfid read shows nothing on the Flipper itself, so the light and buzz stand in for its screen. */
    async function celebrate() {
      await run("led b 0");
      await run("led g 255");
      await run("vibro 1");
      await sleep(200);
      await run("vibro 0");
      await run("led g 0");
    }

    async function scan(onReading = () => {}) {
      stopping = false;
      let started = false, chip = null;
      try {
        await run("led b 255");
        if (stopping) return null;
        reading = true;
        const answer = await run("rfid read ask", Infinity, (seen) => {
          if (!started && seen.includes("Reading RFID")) { started = true; onReading(); }
        });
        reading = false;
        chip = Chip.parseCli(answer);
        if (chip) await celebrate().catch(() => {});
      } finally {
        reading = false;
        if (port && !chip) await run("led b 0").catch(() => {});
      }
      if (!chip && !stopping) throw new Error("The Flipper stopped reading. Check that its SD card is in and its firmware is up to date, then try again.");
      return chip;
    }

    async function stop() {
      stopping = true;
      if (port && reading) await write(CTRL_C);
    }

    async function loadSaved(onProgress = () => {}) {
      const listing = await run(`storage list ${FOLDER}`);
      const names = [...listing.matchAll(/^\s*\[F\] ([^"\r\n]+\.rfid) \d+b\r?$/gm)].map((hit) => hit[1]);
      const files = [];
      for (const [i, name] of names.entries()) {
        onProgress(i + 1, names.length);
        files.push({ name, text: await run(`storage read "${FOLDER}/${name}"`) });
      }
      return files;
    }

    function abandon() {
      if (port && reading) write(`${CTRL_C}led b 0\r`).catch(() => {});
    }

    return { connect, disconnect, scan, stop, abandon, loadSaved, get connected() { return port !== null; } };
  }

  globalThis.ChipLink = { createLink };
})();
