/**
 * StegaShield / StegaLSB Core Engine
 * Mendukung:
 * 1. Mode Raw LSB Standar (b1,rgb,lsb,xy + null-byte) -> Kompatibel dengan Zsteg, Aperi'Solve, StegOnline, dll.
 * 2. Mode Terstruktur STG1 (1-bit / 2-bit LSB + Enkripsi AES-256-GCM)
 *
 * Kelompok 1: Irfandi Abdillah (2503015008) & Ramahadi Pratama (2603019001)
 */

const StegoEngine = (() => {
  const MAGIC = [0x53, 0x54, 0x47, 0x31]; // "STG1"
  const HEADER_BYTES = 9; // 4 (magic) + 1 (flags) + 4 (uint32 payload length)
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const PBKDF2_ITERATIONS = 100000;

  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder("utf-8", { fatal: true });

  function assertCryptoAvailable() {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error(
        "Web Crypto API (AES-256) memerlukan konteks aman (localhost atau HTTPS). " +
          "Buka melalui http://localhost/steganografi2 atau kosongkan password untuk mode tanpa enkripsi."
      );
    }
  }

  async function deriveAesKey(password, salt) {
    assertCryptoAvailable();
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      textEncoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );

    return window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptText(plainText, password) {
    assertCryptoAvailable();
    const salt = window.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = window.crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveAesKey(password, salt);

    const encryptedBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      textEncoder.encode(plainText)
    );

    const cipherBytes = new Uint8Array(encryptedBuffer);
    const out = new Uint8Array(SALT_BYTES + IV_BYTES + cipherBytes.length);
    out.set(salt, 0);
    out.set(iv, SALT_BYTES);
    out.set(cipherBytes, SALT_BYTES + IV_BYTES);
    return out;
  }

  async function decryptText(encryptedBytes, password) {
    assertCryptoAvailable();
    if (encryptedBytes.length <= SALT_BYTES + IV_BYTES) {
      throw new Error("Data terenkripsi tidak lengkap atau rusak.");
    }

    const salt = encryptedBytes.slice(0, SALT_BYTES);
    const iv = encryptedBytes.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
    const cipherBytes = encryptedBytes.slice(SALT_BYTES + IV_BYTES);

    const key = await deriveAesKey(password, salt);

    try {
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        cipherBytes
      );
      return textDecoder.decode(new Uint8Array(decryptedBuffer));
    } catch {
      throw new Error("Kunci dekripsi (password) salah atau data stego telah rusak.");
    }
  }

  function countUsableChannels(imageData) {
    const data = imageData.data;
    let usablePixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) {
        usablePixels++;
      }
    }
    return usablePixels * 3;
  }

  function getMaxCapacityBytes(imageData, bitDepth = 1, rawMode = false) {
    const channels = countUsableChannels(imageData);
    const totalBytes = Math.floor((channels * bitDepth) / 8);
    const overhead = rawMode ? 1 : HEADER_BYTES; // rawMode hanya butuh 1 byte null-terminator
    return Math.max(0, totalBytes - overhead);
  }

  function writePacketToPixels(coverImageData, packet, bitDepth, allowTransparentFix = false) {
    const outData = new Uint8ClampedArray(coverImageData.data);
    const totalBits = packet.length * 8;
    const mask = (1 << bitDepth) - 1;
    const clearMask = 0xff ^ mask;

    let bitIdx = 0;

    for (let i = 0; i < outData.length && bitIdx < totalBits; i += 4) {
      if (!allowTransparentFix && outData[i + 3] !== 255) continue;
      if (allowTransparentFix && outData[i + 3] !== 255) {
        outData[i + 3] = 255;
      }

      for (let c = 0; c < 3 && bitIdx < totalBits; c++) {
        let chunk = 0;
        for (let b = 0; b < bitDepth; b++) {
          let bit = 0;
          if (bitIdx < totalBits) {
            const bytePos = bitIdx >> 3;
            const bitInByte = 7 - (bitIdx & 7);
            bit = (packet[bytePos] >> bitInByte) & 1;
            bitIdx++;
          }
          chunk = (chunk << 1) | bit;
        }
        outData[i + c] = (outData[i + c] & clearMask) | chunk;
      }
    }

    return new ImageData(outData, coverImageData.width, coverImageData.height);
  }

  function readBytesFromPixels(imageData, byteCount, bitDepth) {
    const data = imageData.data;
    const neededBits = byteCount * 8;
    const result = new Uint8Array(byteCount);
    const mask = (1 << bitDepth) - 1;

    let bitIdx = 0;

    for (let i = 0; i < data.length && bitIdx < neededBits; i += 4) {
      if (data[i + 3] !== 255) continue;

      for (let c = 0; c < 3 && bitIdx < neededBits; c++) {
        const chunk = data[i + c] & mask;
        for (let b = bitDepth - 1; b >= 0 && bitIdx < neededBits; b--) {
          const bit = (chunk >> b) & 1;
          const bytePos = bitIdx >> 3;
          const bitInByte = 7 - (bitIdx & 7);
          if (bit) {
            result[bytePos] |= 1 << bitInByte;
          }
          bitIdx++;
        }
      }
    }

    if (bitIdx < neededBits) {
      return null;
    }
    return result;
  }

  /**
   * Membaca Raw LSB (b1,rgb,lsb,xy) hingga byte null (0x00).
   */
  function readNullTerminatedRawLsb(imageData, maxReadBytes = 65536) {
    const data = imageData.data;
    const bytes = [];
    let currentByte = 0;
    let bitCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] !== 255) continue;

      for (let c = 0; c < 3; c++) {
        const bit = data[i + c] & 1;
        currentByte = (currentByte << 1) | bit;
        bitCount++;

        if (bitCount === 8) {
          if (currentByte === 0) {
            return new Uint8Array(bytes);
          }
          bytes.push(currentByte);
          if (bytes.length >= maxReadBytes) {
            return null;
          }
          currentByte = 0;
          bitCount = 0;
        }
      }
    }
    return null;
  }

  function calculateMetrics(coverImageData, stegoImageData) {
    const a = coverImageData.data;
    const b = stegoImageData.data;
    let sumSq = 0;
    const channelCount = (a.length / 4) * 3;

    for (let i = 0; i < a.length; i += 4) {
      const dr = a[i] - b[i];
      const dg = a[i + 1] - b[i + 1];
      const db = a[i + 2] - b[i + 2];
      sumSq += dr * dr + dg * dg + db * db;
    }

    const mse = sumSq / channelCount;
    const psnr = mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
    return { mse, psnr };
  }

  /**
   * mode: "raw" (1-bit RGB standar tanpa header, kompatibel Zsteg/web lain)
   *       "stg1" (header STG1, mendukung 1-bit/2-bit dan AES-256)
   */
  async function embedMessage(
    coverImageData,
    message,
    password = "",
    bitDepth = 1,
    mode = "raw"
  ) {
    if (!message || message.length === 0) {
      throw new Error("Pesan rahasia tidak boleh kosong.");
    }

    const useEncryption = password.length > 0;
    // Jika user mengisi password, otomatis pakai mode STG1 terstruktur
    const effectiveMode = useEncryption || bitDepth > 1 ? "stg1" : mode;

    let packet;
    let payloadBytesLen;

    if (effectiveMode === "raw") {
      const msgBytes = textEncoder.encode(message);
      const maxBytes = getMaxCapacityBytes(coverImageData, 1, true);
      if (msgBytes.length > maxBytes) {
        throw new Error(
          `Pesan terlalu panjang (${msgBytes.length} byte). Kapasitas maksimum gambar ini adalah ${maxBytes} byte.`
        );
      }
      // Raw UTF-8 + 0x00 null-terminator (b1,rgb,lsb,xy)
      packet = new Uint8Array(msgBytes.length + 1);
      packet.set(msgBytes, 0);
      packet[msgBytes.length] = 0x00;
      payloadBytesLen = msgBytes.length;
    } else {
      const payload = useEncryption
        ? await encryptText(message, password)
        : textEncoder.encode(message);

      const maxBytes = getMaxCapacityBytes(coverImageData, bitDepth, false);
      if (payload.length > maxBytes) {
        throw new Error(
          `Pesan terlalu panjang (${payload.length} byte). Kapasitas maksimum gambar ini pada ${bitDepth}-bit LSB adalah ${maxBytes} byte.`
        );
      }

      packet = new Uint8Array(HEADER_BYTES + payload.length);
      packet.set(MAGIC, 0);
      packet[4] = useEncryption ? 1 : 0;

      const len = payload.length;
      packet[5] = (len >>> 24) & 0xff;
      packet[6] = (len >>> 16) & 0xff;
      packet[7] = (len >>> 8) & 0xff;
      packet[8] = len & 0xff;
      packet.set(payload, HEADER_BYTES);
      payloadBytesLen = payload.length;
    }

    const stegoImageData = writePacketToPixels(
      coverImageData,
      packet,
      bitDepth,
      effectiveMode === "raw"
    );
    const { mse, psnr } = calculateMetrics(coverImageData, stegoImageData);

    return {
      stegoImageData,
      mse,
      psnr,
      totalBits: packet.length * 8,
      payloadBytes: payloadBytesLen,
      encrypted: useEncryption,
      bitDepth,
      mode: effectiveMode,
    };
  }

  function hasMagicHeader(bytes) {
    if (!bytes || bytes.length < HEADER_BYTES) return false;
    return (
      bytes[0] === MAGIC[0] &&
      bytes[1] === MAGIC[1] &&
      bytes[2] === MAGIC[2] &&
      bytes[3] === MAGIC[3]
    );
  }

  function isLikelyReadableText(str) {
    if (!str || str.length === 0) return false;
    // Pastikan bukan deretan control character acak dari gambar biasa
    let printable = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code === 9 || code === 10 || code === 13 || code >= 32) {
        printable++;
      }
    }
    return printable / str.length > 0.9;
  }

  async function extractMessage(stegoImageData, password = "", onProgress = null) {
    const report = async (step, status, detail) => {
      if (typeof onProgress === "function") {
        onProgress(step, status, detail);
        await new Promise((r) => setTimeout(r, 90));
      }
    };

    const totalPixels = stegoImageData.width * stegoImageData.height;
    await report(
      "read",
      "active",
      `Memuat ${stegoImageData.width}×${stegoImageData.height} px (${totalPixels.toLocaleString("id-ID")} piksel)...`
    );
    await report(
      "read",
      "done",
      `${stegoImageData.width}×${stegoImageData.height} px siap dipindai`
    );

    await report("detect", "active", "Memeriksa signature STG1 (1-bit / 2-bit) & Raw LSB...");

    let detectedBitDepth = null;
    let headerBytes = null;

    // 1. Cek format terstruktur STG1 terlebih dahulu (1-bit atau 2-bit)
    for (const depth of [1, 2]) {
      const candidate = readBytesFromPixels(stegoImageData, HEADER_BYTES, depth);
      if (hasMagicHeader(candidate)) {
        detectedBitDepth = depth;
        headerBytes = candidate;
        break;
      }
    }

    if (detectedBitDepth && headerBytes) {
      const flags = headerBytes[4];
      const isEncrypted = (flags & 1) === 1;
      const payloadLength =
        ((headerBytes[5] << 24) >>> 0) +
        (headerBytes[6] << 16) +
        (headerBytes[7] << 8) +
        headerBytes[8];

      await report(
        "detect",
        "done",
        `Terdeteksi format STG1 (${detectedBitDepth}-bit LSB, ${isEncrypted ? "AES-256" : "Plaintext"})`
      );

      const maxBytes = getMaxCapacityBytes(stegoImageData, detectedBitDepth, false);
      if (payloadLength === 0 || payloadLength > maxBytes) {
        await report("extract", "error", "Ukuran payload pada header tidak valid");
        throw new Error("Header pesan tidak valid atau ukuran payload melebihi kapasitas gambar.");
      }

      await report(
        "extract",
        "active",
        `Mengambil ${payloadLength} byte dari kanal R, G, B...`
      );
      const fullPacket = readBytesFromPixels(
        stegoImageData,
        HEADER_BYTES + payloadLength,
        detectedBitDepth
      );
      if (!fullPacket) {
        await report("extract", "error", "Gagal membaca seluruh bit payload");
        throw new Error("Gagal membaca seluruh data payload dari gambar.");
      }
      await report(
        "extract",
        "done",
        `${(payloadLength * 8).toLocaleString("id-ID")} bit (${payloadLength} byte) diekstrak`
      );

      const payload = fullPacket.slice(HEADER_BYTES);
      let message = "";

      if (isEncrypted) {
        if (!password) {
          await report("decrypt", "error", "Password dekripsi AES-256 belum diisi");
          throw new Error(
            "Pesan ini dilindungi enkripsi AES-256. Silakan masukkan kunci dekripsi (password)."
          );
        }
        await report("decrypt", "active", "Menurunkan kunci PBKDF2 & mendekripsi AES-256-GCM...");
        try {
          message = await decryptText(payload, password);
          await report("decrypt", "done", "Dekripsi AES-256-GCM berhasil");
        } catch (err) {
          await report("decrypt", "error", err.message);
          throw err;
        }
      } else {
        await report("decrypt", "active", "Mendekode byte menjadi teks UTF-8...");
        try {
          message = textDecoder.decode(payload);
          await report("decrypt", "done", `Teks UTF-8 valid (${message.length} karakter)`);
        } catch {
          await report("decrypt", "error", "Data teks UTF-8 rusak");
          throw new Error("Data teks UTF-8 rusak atau tidak valid.");
        }
      }

      return {
        message,
        encrypted: isEncrypted,
        bitDepth: detectedBitDepth,
        payloadBytes: payloadLength,
        format: "STG1",
      };
    }

    // 2. Fallback: Cek Raw LSB standar (b1,rgb,lsb,xy) agar bisa membaca dari web lain / Zsteg
    await report("detect", "done", "Signature STG1 tidak ada, mencoba mode Raw LSB (b1,rgb,lsb,xy)");
    await report("extract", "active", "Membaca bit LSB kanal R, G, B hingga null-byte (0x00)...");

    const rawBytes = readNullTerminatedRawLsb(stegoImageData);
    if (rawBytes && rawBytes.length > 0) {
      await report(
        "extract",
        "done",
        `${(rawBytes.length * 8).toLocaleString("id-ID")} bit (${rawBytes.length} byte) diekstrak`
      );
      await report("decrypt", "active", "Memvalidasi dan mendekode teks UTF-8...");
      try {
        const decoded = textDecoder.decode(rawBytes);
        if (isLikelyReadableText(decoded)) {
          await report("decrypt", "done", `Teks UTF-8 valid (${decoded.length} karakter)`);
          return {
            message: decoded,
            encrypted: false,
            bitDepth: 1,
            payloadBytes: rawBytes.length,
            format: "Raw LSB (Standar)",
          };
        }
      } catch {
        // bukan UTF-8 valid
      }
      await report("decrypt", "error", "Byte LSB bukan teks UTF-8 yang valid");
    } else {
      await report("extract", "error", "Tidak ditemukan terminator 0x00 pada bit LSB");
    }

    throw new Error(
      "Tidak ditemukan pesan steganografi yang valid. Pastikan file adalah PNG asli tanpa kompresi ulang."
    );
  }

  function renderDiffMap(coverImageData, stegoImageData, canvas) {
    const w = coverImageData.width;
    const h = coverImageData.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const out = ctx.createImageData(w, h);
    const a = coverImageData.data;
    const b = stegoImageData.data;
    const d = out.data;

    for (let i = 0; i < a.length; i += 4) {
      const dr = Math.abs(a[i] - b[i]) * 128;
      const dg = Math.abs(a[i + 1] - b[i + 1]) * 128;
      const db = Math.abs(a[i + 2] - b[i + 2]) * 128;
      d[i] = Math.min(255, dr);
      d[i + 1] = Math.min(255, dg);
      d[i + 2] = Math.min(255, db);
      d[i + 3] = 255;
    }

    ctx.putImageData(out, 0, 0);
  }

  function renderBitPlane(stegoImageData, canvas) {
    const w = stegoImageData.width;
    const h = stegoImageData.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const out = ctx.createImageData(w, h);
    const src = stegoImageData.data;
    const d = out.data;

    for (let i = 0; i < src.length; i += 4) {
      const lsb = (src[i] & 1) * 255;
      d[i] = lsb;
      d[i + 1] = lsb;
      d[i + 2] = lsb;
      d[i + 3] = 255;
    }

    ctx.putImageData(out, 0, 0);
  }

  function renderDecodeBitMap(stegoImageData, totalBitsUsed, canvas, bitDepth = 1) {
    const w = stegoImageData.width;
    const h = stegoImageData.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const out = ctx.createImageData(w, h);
    const src = stegoImageData.data;
    const d = out.data;

    const usedPixels = Math.ceil(totalBitsUsed / (3 * bitDepth));
    let pixelCounter = 0;

    for (let i = 0; i < src.length; i += 4) {
      const lsb = (src[i] & 1) * 200;
      if (pixelCounter < usedPixels) {
        d[i] = 255;
        d[i + 1] = 40;
        d[i + 2] = 40;
      } else {
        d[i] = lsb;
        d[i + 1] = lsb;
        d[i + 2] = lsb;
      }
      d[i + 3] = 255;
      pixelCounter++;
    }

    ctx.putImageData(out, 0, 0);

    // Penanda posisi: garis penunjuk ke area asli (tanpa menutupi baris lain)
    const endRow = Math.ceil(usedPixels / w);
    const areaW = endRow > 1 ? w : usedPixels;
    const unit = Math.max(2, Math.round(Math.min(w, h) * 0.004));
    const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.024));
    const labelY = endRow + fontSize * 3;

    ctx.strokeStyle = "#ff3b3b";
    ctx.lineWidth = unit;
    ctx.beginPath();
    ctx.moveTo(Math.min(areaW, w) / 2, endRow + unit);
    ctx.lineTo(Math.min(areaW, w) / 2, labelY - fontSize);
    ctx.stroke();

    ctx.font = `bold ${fontSize}px sans-serif`;
    const label = `Pesan di sini: ${usedPixels} piksel, baris 1${endRow > 1 ? "–" + endRow : ""}`;
    const textW = ctx.measureText(label).width;
    const pad = Math.round(fontSize * 0.45);
    ctx.fillStyle = "#e12d2d";
    ctx.fillRect(0, labelY - fontSize - pad, textW + pad * 2, fontSize + pad * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, pad, labelY - pad * 0.2);
  }

  /**
   * Zoom (diperbesar) ke pojok kiri atas: setiap piksel digambar sebagai kotak.
   * Piksel pembawa pesan: merah terang = LSB 1, merah gelap = LSB 0.
   */
  function renderDecodeZoom(stegoImageData, totalBitsUsed, canvas, bitDepth = 1) {
    const w = stegoImageData.width;
    const h = stegoImageData.height;
    const src = stegoImageData.data;
    const usedPixels = Math.ceil(totalBitsUsed / (3 * bitDepth));
    const endRow = Math.ceil(usedPixels / w);

    const cropW = Math.min(w, endRow === 1 ? usedPixels + 20 : 160);
    const cropH = Math.min(h, endRow + 4, 30);
    const scale = Math.max(3, Math.floor(720 / cropW));

    canvas.width = cropW * scale;
    canvas.height = cropH * scale;
    const ctx = canvas.getContext("2d");

    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const idx = (y * w + x) * 4;
        const pixelIndex = y * w + x;
        const bit = src[idx] & 1;
        if (pixelIndex < usedPixels) {
          ctx.fillStyle = bit ? "#ff4040" : "#7a1414";
        } else {
          ctx.fillStyle = bit ? "#9a9a9a" : "#2a2a2a";
        }
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }

    // Garis grid tipis bila skala cukup besar
    if (scale >= 6) {
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= cropW; x++) {
        ctx.beginPath();
        ctx.moveTo(x * scale + 0.5, 0);
        ctx.lineTo(x * scale + 0.5, cropH * scale);
        ctx.stroke();
      }
      for (let y = 0; y <= cropH; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * scale + 0.5);
        ctx.lineTo(cropW * scale, y * scale + 0.5);
        ctx.stroke();
      }
    }

    return { cropW, cropH, usedPixels, endRow };
  }

  /**
   * Mengambil beberapa byte pertama (bit, hex, karakter) untuk tabel proses decode.
   */
  function getLeadingBytes(stegoImageData, count, bitDepth = 1) {
    const bytes = readBytesFromPixels(stegoImageData, count, bitDepth);
    if (!bytes) return [];
    return Array.from(bytes).map((v, i) => ({
      index: i,
      value: v,
      bits: v.toString(2).padStart(8, "0"),
      hex: v.toString(16).toUpperCase().padStart(2, "0"),
      char: v >= 32 && v < 127 ? String.fromCharCode(v) : v === 0 ? "NULL" : "·",
    }));
  }

  function getSamplePixelBits(stegoImageData, bitDepth = 1, maxPixels = 3) {
    const src = stegoImageData.data;
    const samples = [];
    const mask = (1 << bitDepth) - 1;
    let pCount = 0;

    for (let i = 0; i < src.length && pCount < maxPixels; i += 4) {
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      samples.push({
        index: pCount,
        r,
        g,
        b,
        rBin: r.toString(2).padStart(8, "0"),
        gBin: g.toString(2).padStart(8, "0"),
        bBin: b.toString(2).padStart(8, "0"),
        rLsb: (r & mask).toString(2).padStart(bitDepth, "0"),
        gLsb: (g & mask).toString(2).padStart(bitDepth, "0"),
        bLsb: (b & mask).toString(2).padStart(bitDepth, "0"),
      });
      pCount++;
    }
    return samples;
  }

  return {
    getMaxCapacityBytes,
    embedMessage,
    extractMessage,
    renderDiffMap,
    renderBitPlane,
    renderDecodeBitMap,
    renderDecodeZoom,
    getLeadingBytes,
    getSamplePixelBits,
  };
})();
