const fs = require('fs');

function lexSign(buf, starts, lens, a, b) {
  const aStart = starts[a];
  const bStart = starts[b];
  const aLen = lens[a];
  const bLen = lens[b];
  const shared = aLen < bLen ? aLen : bLen;
  if (shared > 64) {
    return buf.compare(buf, bStart, bStart + bLen, aStart, aStart + aLen);
  }
  for (let k = 0; k < shared; k++) {
    const d = buf[aStart + k] - buf[bStart + k];
    if (d !== 0) return d;
  }
  return aLen - bLen;
}

function emit(path, text) {
  if (!path) {
    process.stdout.write(text);
    return;
  }
  try {
    fs.writeFileSync(path, text);
  } catch (e) {
    if (!e || e.code !== 'ENOENT') throw e;
    const slash = path.lastIndexOf('/');
    if (slash > 0) fs.mkdirSync(path.slice(0, slash), { recursive: true });
    fs.writeFileSync(path, text);
  }
}

function main() {
  let inPath = process.argv[2];
  let outPath = process.argv[3];
  if (!inPath) {
    const names = fs.readdirSync('/input');
    let name = names[0];
    for (let j = 0; j < names.length; j++) {
      if (names[j].endsWith('.in')) {
        name = names[j];
        break;
      }
    }
    inPath = '/input/' + name;
    outPath = '/output/' + (name.endsWith('.in') ? name.slice(0, -3) : name) + '.out';
  }

  const buf = fs.readFileSync(inPath);
  const n = buf.length;

  let cap = 1024;
  while (cap < 262144 && cap * 24 < n) cap <<= 1;
  let mask = cap - 1;
  let hashes = new Int32Array(cap);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let occupied = new Int32Array(cap - (cap >> 2));
  let distinct = 0;

  let i = 0;
  while (i < n) {
    while (i < n && buf[i] <= 32) i++;
    if (i >= n) break;
    const start = i;
    let h = 5381;
    let c = buf[i];
    while (c > 32) {
      h = (Math.imul(h, 31) + c) | 0;
      i++;
      if (i >= n) break;
      c = buf[i];
    }
    const len = i - start;

    let slot = (h ^ (h >>> 16)) & mask;
    for (;;) {
      const cnt = counts[slot];
      if (cnt === 0) {
        if ((distinct + 1) * 5 > cap * 3) {
          const newCap = cap << 1;
          const newMask = newCap - 1;
          const nHashes = new Int32Array(newCap);
          const nStarts = new Int32Array(newCap);
          const nLens = new Int32Array(newCap);
          const nCounts = new Int32Array(newCap);
          const nOccupied = new Int32Array(newCap - (newCap >> 2));
          for (let j = 0; j < distinct; j++) {
            const old = occupied[j];
            const hh = hashes[old];
            let ns = (hh ^ (hh >>> 16)) & newMask;
            while (nCounts[ns] !== 0) ns = (ns + 1) & newMask;
            nHashes[ns] = hh;
            nStarts[ns] = starts[old];
            nLens[ns] = lens[old];
            nCounts[ns] = counts[old];
            nOccupied[j] = ns;
          }
          cap = newCap;
          mask = newMask;
          hashes = nHashes;
          starts = nStarts;
          lens = nLens;
          counts = nCounts;
          occupied = nOccupied;
          slot = (h ^ (h >>> 16)) & mask;
          continue;
        }
        hashes[slot] = h;
        starts[slot] = start;
        lens[slot] = len;
        counts[slot] = 1;
        occupied[distinct] = slot;
        distinct++;
        break;
      }
      if (hashes[slot] === h && lens[slot] === len) {
        const s2 = starts[slot];
        let same;
        if (len > 64) {
          same = buf.compare(buf, s2, s2 + len, start, start + len) === 0;
        } else {
          let k = len - 1;
          while (k >= 0 && buf[s2 + k] === buf[start + k]) k--;
          same = k < 0;
        }
        if (same) {
          counts[slot] = cnt + 1;
          break;
        }
      }
      slot = (slot + 1) & mask;
    }
  }

  const top = new Int32Array(10);
  let topN = 0;
  for (let j = 0; j < distinct; j++) {
    const slot = occupied[j];
    const cnt = counts[slot];
    if (topN === 10) {
      const worst = top[9];
      const worstCnt = counts[worst];
      if (cnt < worstCnt) continue;
      if (cnt === worstCnt && lexSign(buf, starts, lens, slot, worst) >= 0) continue;
    }
    let pos = topN < 10 ? topN : 9;
    while (pos > 0) {
      const prev = top[pos - 1];
      const prevCnt = counts[prev];
      if (cnt > prevCnt || (cnt === prevCnt && lexSign(buf, starts, lens, slot, prev) < 0)) {
        top[pos] = prev;
        pos--;
      } else {
        break;
      }
    }
    top[pos] = slot;
    if (topN < 10) topN++;
  }

  let out = '';
  for (let j = 0; j < topN; j++) {
    const slot = top[j];
    out += buf.toString('ascii', starts[slot], starts[slot] + lens[slot]) + ' ' + counts[slot] + '\n';
  }
  emit(outPath, out);
}

main();
