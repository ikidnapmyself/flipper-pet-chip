# Chip Reader

**[Open the app](https://ikidnapmyself.github.io/flipper-pet-chip/)**

A web page that reads pet microchips with a Flipper Zero. Press one button, see the animal.

There's nothing to install on the Flipper. The page uses the Flipper's own `rfid read ask` command over USB, so it only looks for the kind of signal pet chips use and never switches modes.

## Use it

1. Open [the app](https://ikidnapmyself.github.io/flipper-pet-chip/) in Chrome, Edge or Brave on a computer.
2. Plug in the Flipper, close qFlipper and leave the Flipper on its home screen.
3. Press **Scan** and hold the back of the Flipper against the animal, starting between the shoulder blades. Its light is blue while it scans. It flashes green and buzzes when it finds a chip. The Flipper's screen doesn't change.

**Add by hand** takes a 15-digit chip number, so you can add a pet without scanning it. A later scan of that chip finds the same pet.

**Load from Flipper** reads the chips already saved in `SD/lfrfid`. **Open file** takes `.rfid` files and Chip Reader backups. Both add pets to your list, named after their files. Details you've already saved are never overwritten by a chip file.

## What a chip holds

A pet chip holds a 15-digit number and nothing about the animal. The page shows the country or chip maker behind the number, and the temperature if the chip has a sensor. Names and owners are kept by registries, which the page links to.

The list is saved in the browser's local storage for the address you open, under the chip's number. Photos are cropped square and shrunk to fit there. Another browser or port has its own list, and clearing site data deletes it, so use **Download backup**. Each record in the backup starts with the 15-digit chip number and includes the photo. Names and details never go to the chip or the Flipper, and nothing is uploaded. The only exception is the Chipnummer button, which passes the chip number to that site when you press it.

## Change it

Serve the page locally with `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` and open http://localhost:8000. Run `tests/run.sh` after any change. `tools/make_codes.mjs` rebuilds the country and maker lists in `docs/codes.js`. The fonts in `docs/fonts` use the SIL Open Font License.

## License

[MIT](LICENSE). Not affiliated with Flipper Devices.
