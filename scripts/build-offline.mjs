import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const baseline = new URL('../baseline/', import.meta.url);
const assets = new URL('../simulator/assets/three/', import.meta.url);
const distribution = new URL('../simulator/dist/', import.meta.url);
const originalName = 'TC_Bonder_3D_Learn_v0_4_7.html';
const libraryHash = 'ec0a84377f1dce9d55b98f04ac7057376fa5371c33ab1cd907b85ae5f18fab7e';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export async function buildOffline(destination = distribution) {
  const [html, manifest, three] = await Promise.all([
    readFile(new URL(originalName, baseline)),
    readFile(new URL('manifest.json', baseline), 'utf8'),
    readFile(new URL('three.min.js', assets))
  ]);
  const original = JSON.parse(manifest).items.find(item => item.tracked_path === 'baseline/' + originalName);
  if (sha256(html) !== original?.sha256 || sha256(three) !== libraryHash) {
    throw new Error('Simulator source or Three.js checksum mismatch');
  }

  const text = html.toString('utf8');
  const loaderChoice = 'const preferLocal=false;';
  if (text.split(loaderChoice).length !== 2) {
    throw new Error('Expected exactly one v4.7 local-loader switch');
  }
  await mkdir(destination, { recursive: true });
  const output = new URL('index.html', destination);
  await Promise.all([
    writeFile(output, text.replace(loaderChoice, 'const preferLocal=true;')),
    writeFile(new URL('three.min.js', destination), three),
    copyFile(new URL('LICENSE', assets), new URL('THREE-LICENSE.txt', destination))
  ]);
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Offline v4.7: ' + fileURLToPath(await buildOffline()));
}
