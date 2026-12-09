/**
 * StegaShield UI Controller
 * Kelompok 1: Irfandi Abdillah (2503015008) & Ramahadi Pratama (2603019001)
 */

(() => {
  const utf8Encoder = new TextEncoder();

  // State
  let coverImageData = null;
  let coverDataUrl = null;
  let stegoImageData = null;
  let decodeImageData = null;

  // DOM Elements - Tabs
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  // DOM Elements - Encode
  const encodeDropzone = document.getElementById("encode-dropzone");
  const encodeFileInput = document.getElementById("encode-file-input");
  const encodePlaceholder = document.getElementById("encode-placeholder");
  const encodePreview = document.getElementById("encode-preview");
  const encodeImageMeta = document.getElementById("encode-image-meta");
  const metaResolution = document.getElementById("meta-resolution");
  const metaCapacity = document.getElementById("meta-capacity");
  const metaFilesize = document.getElementById("meta-filesize");
  const encodeBitdepth = document.getElementById("encode-bitdepth");
  const secretMessage = document.getElementById("secret-message");
  const encodePassword = document.getElementById("encode-password");
  const capacityPill = document.getElementById("capacity-pill");
  const capacityBar = document.getElementById("capacity-bar");
  const capacityHint = document.getElementById("capacity-hint");
  const btnSampleCover = document.getElementById("btn-sample-cover");
  const btnEncode = document.getElementById("btn-encode");
  const btnEncodeReset = document.getElementById("btn-encode-reset");
  const encodeStatus = document.getElementById("encode-status");

  // DOM Elements - Encode Result
  const encodeResultCard = document.getElementById("encode-result-card");
  const resultCoverImg = document.getElementById("result-cover-img");
  const resultStegoImg = document.getElementById("result-stego-img");
  const btnDownloadStego = document.getElementById("btn-download-stego");
  const metricMse = document.getElementById("metric-mse");
  const metricPsnr = document.getElementById("metric-psnr");
  const metricBits = document.getElementById("metric-bits");
  const metricMode = document.getElementById("metric-mode");

  // DOM Elements - Decode
  const decodeDropzone = document.getElementById("decode-dropzone");
  const decodeFileInput = document.getElementById("decode-file-input");
  const decodePlaceholder = document.getElementById("decode-placeholder");
  const decodePreview = document.getElementById("decode-preview");
  const decodePassword = document.getElementById("decode-password");
  const btnDecode = document.getElementById("btn-decode");
  const btnDecodeReset = document.getElementById("btn-decode-reset");
  const decodeStatus = document.getElementById("decode-status");
  const decodeBadges = document.getElementById("decode-badges");
  const decodedOutput = document.getElementById("decoded-output");
  const btnCopyDecoded = document.getElementById("btn-copy-decoded");
  const decodeStepsBox = document.getElementById("decode-steps-box");
  const decodeStepList = document.getElementById("decode-step-list");
  const decodeVisualsBox = document.getElementById("decode-visuals-box");
  const decodeBitplaneCanvas = document.getElementById("decode-bitplane-canvas");
  const decodePixelStrip = document.getElementById("decode-pixel-strip");

  // DOM Elements - Analysis
  const analysisEmpty = document.getElementById("analysis-empty");
  const analysisVisuals = document.getElementById("analysis-visuals");
  const analysisStatusText = document.getElementById("analysis-status-text");
  const canvasDiff = document.getElementById("canvas-diff");
  const canvasBitplane = document.getElementById("canvas-bitplane");

  // Tab Navigation
  function switchTab(target) {
    tabButtons.forEach((b) => {
      const active = b.dataset.tab === target;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${target}`);
    });
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.dataset.jumpTab);
      document.querySelector(".app-frame")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // Password Toggle
  document.querySelectorAll(".btn-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.textContent = isHidden ? "Tutup" : "Lihat";
    });
  });

  // Helpers
  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showAlert(el, message, type = "info") {
    el.textContent = message;
    el.className = `alert ${type}`;
  }

  function hideAlert(el) {
    el.className = "alert hidden";
    el.textContent = "";
  }

  function loadImageFileToData(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("File yang dipilih bukan gambar yang valid."));
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          resolve({
            imageData,
            dataUrl: canvas.toDataURL("image/png"),
            width: canvas.width,
            height: canvas.height,
            fileSize: file.size,
          });
        };
        img.onerror = () => reject(new Error("Gagal membaca piksel gambar."));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error("Gagal membaca file dari disk."));
      reader.readAsDataURL(file);
    });
  }

  function imageDataToPngDataUrl(imageData) {
    const canvas = document.createElement("canvas");
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext("2d");
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function wireDropzone(dropzone, fileInput, onFile) {
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });

    fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        onFile(e.target.files[0]);
      }
    });

    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
      });
    });

    dropzone.addEventListener("drop", (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) onFile(file);
    });
  }

  // Capacity & Validation Updater
  function getSelectedBitConfig() {
    const val = encodeBitdepth.value;
    if (val === "raw") {
      return { bitDepth: 1, mode: "raw" };
    }
    return { bitDepth: Number(val), mode: "stg1" };
  }

  function updateCapacityUI() {
    const { bitDepth, mode } = getSelectedBitConfig();
    const rawMsgBytes = utf8Encoder.encode(secretMessage.value).length;
    const encryptionOverhead = encodePassword.value.length > 0 && rawMsgBytes > 0 ? 44 : 0;
    const totalNeeded = rawMsgBytes + encryptionOverhead;

    if (!coverImageData) {
      capacityPill.textContent = `${totalNeeded} / 0 byte`;
      capacityPill.classList.remove("over");
      capacityBar.style.width = "0%";
      capacityBar.className = "bar-fill";
      capacityHint.textContent = "Pilih gambar terlebih dahulu untuk melihat kapasitas.";
      btnEncode.disabled = true;
      return;
    }

    const isRaw = mode === "raw" && encryptionOverhead === 0;
    const maxBytes = StegoEngine.getMaxCapacityBytes(coverImageData, bitDepth, isRaw);
    metaCapacity.textContent = `${formatBytes(maxBytes)} (${maxBytes.toLocaleString("id-ID")} B)`;

    const pct = maxBytes > 0 ? Math.min(100, (totalNeeded / maxBytes) * 100) : 100;
    const isOver = totalNeeded > maxBytes;

    capacityPill.textContent = `${totalNeeded.toLocaleString("id-ID")} / ${maxBytes.toLocaleString("id-ID")} byte`;
    capacityPill.classList.toggle("over", isOver);

    capacityBar.style.width = `${pct}%`;
    capacityBar.className = "bar-fill";
    if (isOver) {
      capacityBar.classList.add("over");
      capacityHint.textContent = "Pesan melebihi kapasitas gambar. Gunakan gambar lebih besar atau mode 2-bit LSB.";
    } else if (pct > 75) {
      capacityBar.classList.add("warn");
      capacityHint.textContent = `Terpakai ${pct.toFixed(1)}% dari kapasitas maksimum.`;
    } else if (encryptionOverhead > 0) {
      capacityHint.textContent = `Mode terenkripsi AES-256 (+44 byte overhead, ${pct.toFixed(1)}% kapasitas).`;
    } else if (isRaw) {
      capacityHint.textContent = `Mode Raw LSB standar (b1,rgb,lsb,xy) — terbaca oleh Zsteg, Aperi'Solve & web LSB lain (${pct.toFixed(1)}% kapasitas).`;
    } else {
      capacityHint.textContent = `Terpakai ${pct.toFixed(1)}% dari kapasitas maksimum.`;
    }

    btnEncode.disabled = rawMsgBytes === 0 || isOver;
  }

  // Cover Image Handler
  async function handleCoverFile(file) {
    hideAlert(encodeStatus);
    try {
      const loaded = await loadImageFileToData(file);
      applyCoverData(loaded.imageData, loaded.dataUrl, loaded.width, loaded.height, loaded.fileSize);
    } catch (err) {
      showAlert(encodeStatus, err.message, "error");
    }
  }

  function applyCoverData(imageData, dataUrl, width, height, fileSize) {
    coverImageData = imageData;
    coverDataUrl = dataUrl;
    encodePreview.src = dataUrl;
    encodePreview.classList.remove("hidden");
    encodePlaceholder.classList.add("hidden");

    metaResolution.textContent = `${width} × ${height} px`;
    metaFilesize.textContent = formatBytes(fileSize);
    encodeImageMeta.classList.remove("hidden");
    encodeResultCard.classList.add("hidden");

    updateCapacityUI();
  }

  // Generate Sample Cover Image
  btnSampleCover.addEventListener("click", () => {
    hideAlert(encodeStatus);
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 400;
    const ctx = canvas.getContext("2d");

    // Rich gradient sky & geometric landscape for realistic LSB testing
    const grad = ctx.createLinearGradient(0, 0, 640, 400);
    grad.addColorStop(0, "#1e3a8a");
    grad.addColorStop(0.55, "#0f766e");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 400);

    // Sun / glow
    ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
    ctx.beginPath();
    ctx.arc(490, 105, 48, 0, Math.PI * 2);
    ctx.fill();

    // Mountains
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, 400);
    ctx.lineTo(0, 270);
    ctx.lineTo(150, 175);
    ctx.lineTo(310, 285);
    ctx.lineTo(460, 160);
    ctx.lineTo(640, 260);
    ctx.lineTo(640, 400);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(0, 400);
    ctx.lineTo(0, 320);
    ctx.lineTo(220, 235);
    ctx.lineTo(410, 330);
    ctx.lineTo(560, 240);
    ctx.lineTo(640, 305);
    ctx.lineTo(640, 400);
    ctx.closePath();
    ctx.fill();

    // Watermark label
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "600 14px sans-serif";
    ctx.fillText("StegaShield Sample Cover (640x400)", 18, 30);

    const imageData = ctx.getImageData(0, 0, 640, 400);
    const dataUrl = canvas.toDataURL("image/png");
    applyCoverData(imageData, dataUrl, 640, 400, Math.round(dataUrl.length * 0.75));
  });

  wireDropzone(encodeDropzone, encodeFileInput, handleCoverFile);
  secretMessage.addEventListener("input", updateCapacityUI);
  encodePassword.addEventListener("input", updateCapacityUI);
  encodeBitdepth.addEventListener("change", updateCapacityUI);

  // Encode Button
  btnEncode.addEventListener("click", async () => {
    if (!coverImageData) return;
    hideAlert(encodeStatus);
    btnEncode.disabled = true;
    const originalText = btnEncode.textContent;
    btnEncode.textContent = "Memproses...";

    try {
      const { bitDepth, mode } = getSelectedBitConfig();
      const result = await StegoEngine.embedMessage(
        coverImageData,
        secretMessage.value,
        encodePassword.value,
        bitDepth,
        mode
      );

      stegoImageData = result.stegoImageData;
      const stegoUrl = imageDataToPngDataUrl(stegoImageData);

      resultCoverImg.src = coverDataUrl;
      resultStegoImg.src = stegoUrl;
      btnDownloadStego.href = stegoUrl;

      metricMse.textContent = result.mse.toFixed(6);
      metricPsnr.textContent =
        result.psnr === Infinity ? "∞ dB" : `${result.psnr.toFixed(2)} dB`;
      metricBits.textContent = `${result.totalBits.toLocaleString("id-ID")} bit`;
      const modeLabel =
        result.mode === "raw"
          ? "Raw LSB (Kompatibel Web Lain)"
          : result.encrypted
          ? "Terenkripsi AES-256"
          : "Mode STG1";
      metricMode.textContent = `${result.bitDepth}-bit LSB • ${modeLabel}`;

      encodeResultCard.classList.remove("hidden");
      showAlert(
        encodeStatus,
        "Pesan berhasil disisipkan ke dalam gambar! Silakan unduh Stego-Image (PNG) di bawah.",
        "success"
      );

      // Update Analysis Tab
      StegoEngine.renderDiffMap(coverImageData, stegoImageData, canvasDiff);
      StegoEngine.renderBitPlane(stegoImageData, canvasBitplane);
      analysisEmpty.classList.add("hidden");
      analysisVisuals.classList.remove("hidden");
      analysisStatusText.textContent = `Menampilkan analisis ${coverImageData.width}×${coverImageData.height} px (${result.bitDepth}-bit LSB).`;
    } catch (err) {
      showAlert(encodeStatus, err.message, "error");
    } finally {
      btnEncode.textContent = originalText;
      updateCapacityUI();
    }
  });

  // Reset Encode
  btnEncodeReset.addEventListener("click", () => {
    coverImageData = null;
    coverDataUrl = null;
    stegoImageData = null;
    encodeFileInput.value = "";
    encodePreview.src = "";
    encodePreview.classList.add("hidden");
    encodePlaceholder.classList.remove("hidden");
    encodeImageMeta.classList.add("hidden");
    encodeResultCard.classList.add("hidden");
    secretMessage.value = "";
    encodePassword.value = "";
    hideAlert(encodeStatus);
    analysisEmpty.classList.remove("hidden");
    analysisVisuals.classList.add("hidden");
    analysisStatusText.textContent =
      "Lakukan proses Sisipkan Pesan terlebih dahulu untuk melihat visualisasi langsung.";
    updateCapacityUI();
  });

  function resetDecodeSteps(show = false) {
    if (!decodeStepsBox || !decodeStepList) return;
    decodeStepsBox.classList.toggle("hidden", !show);
    decodeStepList.querySelectorAll(".step-item").forEach((item) => {
      item.className = "step-item";
      const detail = item.querySelector(".step-detail");
      if (detail) detail.textContent = "Menunggu...";
    });
  }

  function updateDecodeStep(step, status, detailText) {
    if (!decodeStepList) return;
    const item = decodeStepList.querySelector(`[data-step="${step}"]`);
    if (!item) return;
    item.className = `step-item ${status}`;
    const detail = item.querySelector(".step-detail");
    if (detail && detailText) {
      detail.textContent = detailText;
    }
  }

  function renderPixelStrip(imageData, bitDepth) {
    if (!decodePixelStrip) return;
    const samples = StegoEngine.getSamplePixelBits(imageData, bitDepth, 3);
    const splitBin = (bin) => {
      const keep = bin.slice(0, 8 - bitDepth);
      const lsb = bin.slice(8 - bitDepth);
      return `${keep}<span class="lsb-bit">${lsb}</span>`;
    };

    decodePixelStrip.innerHTML = samples
      .map(
        (p) => `
      <div class="pixel-row">
        <span class="pixel-swatch" style="background: rgb(${p.r}, ${p.g}, ${p.b})"></span>
        <div class="pixel-info">
          <strong>Piksel #${p.index} (RGB: ${p.r}, ${p.g}, ${p.b})</strong>
          <div class="bin-line">
            <span class="bin-ch">R:${splitBin(p.rBin)}</span>
            <span class="bin-ch">G:${splitBin(p.gBin)}</span>
            <span class="bin-ch">B:${splitBin(p.bBin)}</span>
          </div>
        </div>
      </div>`
      )
      .join("");
  }

  function renderByteTable(imageData, result) {
    const body = document.getElementById("decode-byte-body");
    if (!body) return;
    const isStg = result.format === "STG1";
    const totalLen = isStg ? 9 + result.payloadBytes : result.payloadBytes + 1;
    const count = Math.min(12, totalLen);
    const rows = StegoEngine.getLeadingBytes(imageData, count, result.bitDepth);

    const roleOf = (i) => {
      if (isStg) {
        if (i < 4) return ["role-header", "Signature STG1"];
        if (i === 4) return ["role-header", "Flag enkripsi"];
        if (i < 9) return ["role-header", "Panjang pesan"];
        return ["role-msg", result.encrypted ? "Data terenkripsi" : "Isi pesan"];
      }
      if (i === result.payloadBytes) return ["role-end", "Akhir pesan (0x00)"];
      return ["role-msg", "Isi pesan"];
    };

    body.innerHTML = rows
      .map((r) => {
        const [cls, label] = roleOf(r.index);
        return `<tr class="${cls}">
          <td>${r.index}</td>
          <td>${r.bits}</td>
          <td>0x${r.hex}</td>
          <td class="ch">${r.char === " " ? "␣" : r.char.replace(/</g, "&lt;")}</td>
          <td><span class="role">${label}</span></td>
        </tr>`;
      })
      .join("");
  }

  // Decode Image Handler
  async function handleDecodeFile(file) {
    hideAlert(decodeStatus);
    decodedOutput.value = "";
    decodeBadges.innerHTML = "";
    btnCopyDecoded.disabled = true;
    resetDecodeSteps(false);
    decodeVisualsBox?.classList.add("hidden");

    try {
      const loaded = await loadImageFileToData(file);
      decodeImageData = loaded.imageData;
      decodePreview.src = loaded.dataUrl;
      decodePreview.classList.remove("hidden");
      decodePlaceholder.classList.add("hidden");
      btnDecode.disabled = false;
    } catch (err) {
      showAlert(decodeStatus, err.message, "error");
    }
  }

  wireDropzone(decodeDropzone, decodeFileInput, handleDecodeFile);

  // Decode Button
  btnDecode.addEventListener("click", async () => {
    if (!decodeImageData) return;
    hideAlert(decodeStatus);
    resetDecodeSteps(true);
    btnDecode.disabled = true;
    const originalText = btnDecode.textContent;
    btnDecode.textContent = "Mengekstrak...";

    try {
      const result = await StegoEngine.extractMessage(
        decodeImageData,
        decodePassword.value,
        updateDecodeStep
      );

      decodedOutput.value = result.message;
      btnCopyDecoded.disabled = false;

      decodeBadges.innerHTML = `
        <span class="pill ${result.encrypted ? "secure" : ""}">
          ${result.encrypted ? "Terenkripsi AES-256-GCM" : "Plaintext UTF-8"}
        </span>
        <span class="pill">${result.format || "STG1"}</span>
        <span class="pill">${result.bitDepth}-bit LSB</span>
        <span class="pill">${result.payloadBytes} byte payload</span>
      `;

      // Tampilkan visualisasi area piksel & sampel bit LSB
      const headerOverhead = result.format === "STG1" ? 9 : 1;
      const totalBitsUsed = (result.payloadBytes + headerOverhead) * 8;
      StegoEngine.renderDecodeBitMap(
        decodeImageData,
        totalBitsUsed,
        decodeBitplaneCanvas,
        result.bitDepth
      );
      const zoomInfo = StegoEngine.renderDecodeZoom(
        decodeImageData,
        totalBitsUsed,
        document.getElementById("decode-zoom-canvas"),
        result.bitDepth
      );
      document.getElementById("decode-zoom-caption").textContent =
        `Zoom Pojok Kiri Atas (${zoomInfo.cropW}×${zoomInfo.cropH} piksel diperbesar) — ` +
        `${zoomInfo.usedPixels} piksel pertama berisi pesan`;
      renderPixelStrip(decodeImageData, result.bitDepth);
      renderByteTable(decodeImageData, result);
      decodeVisualsBox?.classList.remove("hidden");

      showAlert(decodeStatus, "Pesan rahasia berhasil diekstrak!", "success");
    } catch (err) {
      decodedOutput.value = "";
      decodeBadges.innerHTML = "";
      btnCopyDecoded.disabled = true;
      showAlert(decodeStatus, err.message, "error");
    } finally {
      btnDecode.textContent = originalText;
      btnDecode.disabled = false;
    }
  });

  // Copy Decoded Output
  btnCopyDecoded.addEventListener("click", async () => {
    if (!decodedOutput.value) return;
    try {
      await navigator.clipboard.writeText(decodedOutput.value);
      const prev = btnCopyDecoded.textContent;
      btnCopyDecoded.textContent = "Tersalin!";
      setTimeout(() => {
        btnCopyDecoded.textContent = prev;
      }, 1500);
    } catch {
      decodedOutput.select();
      document.execCommand("copy");
    }
  });

  // Reset Decode
  btnDecodeReset.addEventListener("click", () => {
    decodeImageData = null;
    decodeFileInput.value = "";
    decodePreview.src = "";
    decodePreview.classList.add("hidden");
    decodePlaceholder.classList.remove("hidden");
    decodePassword.value = "";
    decodedOutput.value = "";
    decodeBadges.innerHTML = "";
    btnDecode.disabled = true;
    btnCopyDecoded.disabled = true;
    resetDecodeSteps(false);
    decodeVisualsBox?.classList.add("hidden");
    hideAlert(decodeStatus);
  });

  updateCapacityUI();
})();
