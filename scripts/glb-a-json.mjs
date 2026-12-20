// Convierte un .glb en glTF con datos embebidos (base64) guardado como .json.
// Uso: node scripts/glb-a-json.mjs entrada.glb salida.json
import { readFileSync, writeFileSync } from "node:fs";

const [, , input, output] = process.argv;
const buf = readFileSync(input);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error("No es un archivo GLB");
let offset = 12;
let json;
let bin;
while (offset < buf.length) {
  const len = buf.readUInt32LE(offset);
  const type = buf.readUInt32LE(offset + 4);
  const data = buf.subarray(offset + 8, offset + 8 + len);
  if (type === 0x4e4f534a) json = JSON.parse(data.toString("utf8"));
  else if (type === 0x004e4942) bin = data;
  offset += 8 + len;
}
if (!json) throw new Error("GLB sin bloque JSON");
if (bin) json.buffers[0].uri = `data:application/octet-stream;base64,${bin.toString("base64")}`;
writeFileSync(output, JSON.stringify(json));
console.log(`${output}: ${(JSON.stringify(json).length / 1e6).toFixed(1)} MB`);
