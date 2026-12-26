/* Imitates the firmware 1.4+ command line: echo, ANSI codes, small chunks and the open-app refusal. */
globalThis.fakeFlipper = ({ card = null, files = {}, appOpen = false, delay = 30 } = {}) => {
  const log = [];
  let out, line = "", scanning = null, live = false;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const send = (text) => { for (let i = 0; i < text.length; i += 7) if (live) out.enqueue(enc.encode(text.slice(i, i + 7))); };
  const prompt = () => send("\r\n\x1b[0m>: \x1b[4h");
  const finish = (body) => { scanning = null; send(`${body}Reading stopped\r\n`); prompt(); };
  function run(command) {
    send("\r\n");
    if (command) log.push(command);
    const read = command.match(/^storage read "\/ext\/lfrfid\/(.+)"$/);
    if (command === "rfid read ask") {
      if (appOpen) { send("\x1b[31mthis command cannot be run while an application is open\x1b[0m"); return prompt(); }
      send("Reading RFID...\r\nPress Ctrl+C to abort\r\n");
      scanning = setTimeout(() => { if (flipper.card) finish(`${flipper.card}\r\nID: x\r\n`); }, delay);
      return;
    }
    if (command === "storage list /ext/lfrfid") send("\t[D] assets\r\n" + Object.entries(files).map(([name, text]) => `\t[F] ${name} ${text.length}b\r\n`).join(""));
    else if (read) send(`Size: ${files[read[1]].length}\r\n${files[read[1]]}\r\n`);
    prompt();
  }
  const port = {
    getInfo: () => ({ usbVendorId: 0x0483, usbProductId: 0x5740 }),
    async open() {
      live = true;
      port.readable = new ReadableStream({ start(controller) { out = controller; }, cancel() { live = false; } });
      port.writable = new WritableStream({ write(bytes) {
        for (const key of dec.decode(bytes)) {
          if (key === "\x03") { if (scanning) { clearTimeout(scanning); finish(""); } else { line = ""; prompt(); } }
          else if (key === "\r") { const command = line; line = ""; run(command); }
          else { line += key; send(key); }
        }
      } });
      send("\r\nWelcome to Flipper Zero Command Line Interface!\r\n"); prompt();
    },
    async setSignals() {},
    async close() { live = false; },
  };
  const flipper = { log, card, port, unplug() { live = false; out.error(new Error("lost")); }, serial: { getPorts: async () => [port], requestPort: async () => port } };
  return flipper;
};
