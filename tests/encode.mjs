export function encode({ country, national, animal = 1, retag = 0, fahrenheit = null }) {
  const bits = [];
  const put = (value, length) => { for (let i = 0n; i < length; i++) bits.push(Number((BigInt(value) >> i) & 1n)); };
  put(national, 38); put(country, 10); put(fahrenheit === null ? 0 : 1, 1); put(0, 11); put(retag, 3); put(animal, 1);
  const raw = fahrenheit === null ? 0 : Math.round((fahrenheit - 74) / 0.2);
  put(raw, 8);
  put(fahrenheit === null ? 0 : (raw.toString(2).replaceAll("0", "").length + 1) % 2, 1);
  put(0, 15);
  return bits.join("").match(/.{8}/g).map((byte) => parseInt(byte, 2).toString(16).padStart(2, "0")).join("").toUpperCase();
}
