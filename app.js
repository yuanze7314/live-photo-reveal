const canvas = document.querySelector("#preview");
const ctx = canvas.getContext("2d", { alpha: false });
const fileInput = document.querySelector("#file-input");
const stage = document.querySelector(".stage");
const playButton = document.querySelector("#play-button");
const exportButton = document.querySelector("#export-button");
const resetButton = document.querySelector("#reset-button");
const statusText = document.querySelector("#status-text");
const progress = document.querySelector("#progress");

const durationMs = 3000;
const fps = 30;
const frameCount = Math.round((durationMs / 1000) * fps);
const renderSize = { width: 1080, height: 1920 };

let sourceImage = null;
let sourceName = "photo";
let animationHandle = 0;

const pixelCanvas = document.createElement("canvas");
const pixelCtx = pixelCanvas.getContext("2d", { alpha: false });
const sourceCanvas = document.createElement("canvas");
const sourceCtx = sourceCanvas.getContext("2d", { alpha: false });

sourceCanvas.width = renderSize.width;
sourceCanvas.height = renderSize.height;

function setStatus(message, percent = null) {
  statusText.textContent = message;
  if (percent === null) {
    progress.hidden = true;
    progress.value = 0;
    return;
  }
  progress.hidden = false;
  progress.value = percent;
}

function canRecordCanvas() {
  return typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function";
}

function setReadyState() {
  stage.dataset.state = "ready";
  playButton.disabled = false;
  resetButton.disabled = false;
  exportButton.disabled = !canRecordCanvas();

  if (!canRecordCanvas()) {
    setStatus("当前浏览器不支持盲盒视频录制，请换用 Chrome、Edge 或 Safari");
  }
}

function easeInCubic(t) {
  return t * t * t;
}

function getContainRect(imageWidth, imageHeight) {
  const scale = Math.min(renderSize.width / imageWidth, renderSize.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: (renderSize.width - width) / 2,
    y: (renderSize.height - height) / 2,
    width,
    height,
  };
}

function drawSourceFrame() {
  if (!sourceImage) return;

  sourceCtx.fillStyle = "#171717";
  sourceCtx.fillRect(0, 0, renderSize.width, renderSize.height);

  const coverScale = Math.max(
    renderSize.width / sourceImage.naturalWidth,
    renderSize.height / sourceImage.naturalHeight,
  );
  const coverWidth = sourceImage.naturalWidth * coverScale;
  const coverHeight = sourceImage.naturalHeight * coverScale;
  const coverX = (renderSize.width - coverWidth) / 2;
  const coverY = (renderSize.height - coverHeight) / 2;

  sourceCtx.save();
  sourceCtx.filter = "blur(42px) brightness(0.72) saturate(0.9)";
  sourceCtx.drawImage(sourceImage, coverX, coverY, coverWidth, coverHeight);
  sourceCtx.restore();

  const containRect = getContainRect(sourceImage.naturalWidth, sourceImage.naturalHeight);
  sourceCtx.save();
  sourceCtx.shadowColor = "rgba(0, 0, 0, 0.28)";
  sourceCtx.shadowBlur = 28;
  sourceCtx.drawImage(
    sourceImage,
    containRect.x,
    containRect.y,
    containRect.width,
    containRect.height,
  );
  sourceCtx.restore();
}

function renderFrame(rawProgress, targetCtx = ctx) {
  const t = Math.min(Math.max(rawProgress, 0), 1);
  const eased = easeInCubic(t);
  const minimumCells = 9;
  const maximumCells = 220;
  const cellsAcross = Math.round(minimumCells + (maximumCells - minimumCells) * eased);
  const tinyWidth = Math.max(1, cellsAcross);
  const tinyHeight = Math.max(1, Math.round(cellsAcross * (renderSize.height / renderSize.width)));

  pixelCanvas.width = tinyWidth;
  pixelCanvas.height = tinyHeight;
  pixelCtx.imageSmoothingEnabled = true;
  pixelCtx.clearRect(0, 0, tinyWidth, tinyHeight);
  pixelCtx.drawImage(sourceCanvas, 0, 0, tinyWidth, tinyHeight);

  targetCtx.save();
  targetCtx.imageSmoothingEnabled = false;
  targetCtx.filter = `blur(${Math.max(0, 18 * (1 - eased) - 2)}px) saturate(${0.78 + eased * 0.22})`;
  targetCtx.clearRect(0, 0, renderSize.width, renderSize.height);
  targetCtx.drawImage(pixelCanvas, 0, 0, renderSize.width, renderSize.height);
  targetCtx.restore();

  if (t > 0.9) {
    const finalMix = (t - 0.9) / 0.1;
    targetCtx.save();
    targetCtx.globalAlpha = finalMix;
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.drawImage(sourceCanvas, 0, 0);
    targetCtx.restore();
  }
}

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

function playPreview() {
  if (!sourceImage) return;
  cancelAnimationFrame(animationHandle);
  stage.dataset.state = "playing";
  const startedAt = performance.now();

  function tick(now) {
    const t = Math.min((now - startedAt) / durationMs, 1);
    renderFrame(t);
    if (t < 1) {
      animationHandle = requestAnimationFrame(tick);
      return;
    }
    stage.dataset.state = "ready";
    setStatus("盲盒已打开，可导出动态盲盒包");
  }

  setStatus("正在打开图片盲盒");
  animationHandle = requestAnimationFrame(tick);
}

function chooseVideoMime() {
  const options = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4;codecs=h264",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return options.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

async function recordMotionVideo() {
  const mimeType = chooseVideoMime();
  const stream = canvas.captureStream(0);
  const [track] = stream.getVideoTracks();
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType, videoBitsPerSecond: 8_000_000 } : undefined,
  );
  const chunks = [];

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  const finished = new Promise((resolve, reject) => {
    recorder.addEventListener("stop", () => {
      track.stop();
      if (chunks.length === 0) {
        reject(new Error("No video data was recorded"));
        return;
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" }));
    });
    recorder.addEventListener("error", () => {
      track.stop();
      reject(new Error("Video recording failed"));
    });
  });

  recorder.start(250);
  for (let frame = 0; frame <= frameCount; frame += 1) {
    renderFrame(frame / frameCount);
    if (typeof track.requestFrame === "function") {
      track.requestFrame();
    }
    setStatus("正在生成三秒拆盒视频", Math.round((frame / frameCount) * 72));
    await new Promise((resolve) => setTimeout(resolve, 1000 / fps));
  }
  recorder.stop();
  return finished;
}

function canvasToBlob(type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      reject(new Error("Canvas export failed"));
    }, type, quality);
  });
}

function makeAssetIdentifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ -1) >>> 0;
}

function dosDateTime(date) {
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2);
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = Math.max(date.getFullYear() - 1980, 0);
  return { date: (year << 9) | (month << 5) | day, time };
}

function pushUint16(list, value) {
  list.push(value & 255, (value >>> 8) & 255);
}

function pushUint32(list, value) {
  list.push(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255);
}

async function createZip(files) {
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const stamp = dosDateTime(new Date());

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = new Uint8Array(await file.blob.arrayBuffer());
    const checksum = crc32(data);
    const localHeader = [];

    pushUint32(localHeader, 0x04034b50);
    pushUint16(localHeader, 20);
    pushUint16(localHeader, 0);
    pushUint16(localHeader, 0);
    pushUint16(localHeader, stamp.time);
    pushUint16(localHeader, stamp.date);
    pushUint32(localHeader, checksum);
    pushUint32(localHeader, data.length);
    pushUint32(localHeader, data.length);
    pushUint16(localHeader, name.length);
    pushUint16(localHeader, 0);

    const headerBytes = new Uint8Array([...localHeader, ...name]);
    parts.push(headerBytes, data);

    const centralHeader = [];
    pushUint32(centralHeader, 0x02014b50);
    pushUint16(centralHeader, 20);
    pushUint16(centralHeader, 20);
    pushUint16(centralHeader, 0);
    pushUint16(centralHeader, 0);
    pushUint16(centralHeader, stamp.time);
    pushUint16(centralHeader, stamp.date);
    pushUint32(centralHeader, checksum);
    pushUint32(centralHeader, data.length);
    pushUint32(centralHeader, data.length);
    pushUint16(centralHeader, name.length);
    pushUint16(centralHeader, 0);
    pushUint16(centralHeader, 0);
    pushUint16(centralHeader, 0);
    pushUint16(centralHeader, 0);
    pushUint32(centralHeader, 0);
    pushUint32(centralHeader, offset);
    central.push(new Uint8Array([...centralHeader, ...name]));

    offset += headerBytes.length + data.length;
  }

  const centralOffset = offset;
  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = [];
  pushUint32(end, 0x06054b50);
  pushUint16(end, 0);
  pushUint16(end, 0);
  pushUint16(end, files.length);
  pushUint16(end, files.length);
  pushUint32(end, centralSize);
  pushUint32(end, centralOffset);
  pushUint16(end, 0);

  return new Blob([...parts, ...central, new Uint8Array(end)], { type: "application/zip" });
}

function downloadBlob(blob, filename) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportLivePackage() {
  if (!sourceImage) return;
  if (!canRecordCanvas()) {
    setStatus("当前浏览器不支持盲盒视频录制，无法导出动态视频");
    return;
  }

  exportButton.disabled = true;
  playButton.disabled = true;
  resetButton.disabled = true;

  try {
    setStatus("正在准备图片盲盒包", 5);

    const assetIdentifier = makeAssetIdentifier();
    renderFrame(1);
    const coverBlob = await canvasToBlob("image/jpeg", 0.94);
    const videoBlob = await recordMotionVideo();
    const videoExtension = videoBlob.type.includes("mp4") ? "mp4" : "webm";
    const metadata = {
      assetIdentifier,
      durationSeconds: 3,
      stillImage: "cover.jpg",
      pairedVideo: `motion.${videoExtension}`,
      videoMimeType: videoBlob.type,
      fitMode: "contain-with-blurred-background",
      effect: {
        name: "photo-blind-box",
        curve: "ease-in-cubic",
        direction: "slow-to-fast-unboxing",
        resolution: renderSize,
      },
      note:
        "This package contains the source assets needed for a Live Photo pipeline. iOS Photos requires Apple metadata embedding before it can be imported as a native Live Photo.",
    };

    const metadataBlob = new Blob([JSON.stringify(metadata, null, 2)], { type: "application/json" });
    const readmeBlob = new Blob(
      [
        "Photo Blind Box export\n",
        "\n",
        "Files:\n",
        "- cover.jpg: final still image\n",
        `- motion.${videoExtension}: 3 second reveal video\n`,
        "- live-photo.json: pairing metadata and assetIdentifier\n",
        "\n",
        "The photo is fitted with contain mode, so the original image is preserved without center cropping.\n",
        "To become a native iOS Live Photo, embed the same assetIdentifier into the still image and video QuickTime metadata, then import both assets through PhotoKit or an iOS shortcut/app pipeline.\n",
      ],
      { type: "text/plain" },
    );

    setStatus("正在打包盲盒文件", 90);
    const zip = await createZip([
      { name: "cover.jpg", blob: coverBlob },
      { name: `motion.${videoExtension}`, blob: videoBlob },
      { name: "live-photo.json", blob: metadataBlob },
      { name: "README.txt", blob: readmeBlob },
    ]);
    const cleanName = sourceName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "photo";
    downloadBlob(zip, `${cleanName}-photo-blind-box.zip`);
    setStatus("导出完成：已生成图片盲盒包", 100);
  } catch (error) {
    console.error(error);
    setStatus("导出失败：盲盒视频录制或打包未完成，请换用 Chrome/Edge 后重试");
  } finally {
    setReadyState();
  }
}

fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;

  try {
    setStatus("正在把图片放入盲盒");
    sourceImage = await loadImage(file);
    sourceName = file.name;
    drawSourceFrame();
    renderFrame(0);
    setReadyState();
    if (canRecordCanvas()) {
      setStatus("图片已完整放入盲盒，可打开或导出");
    }
  } catch (error) {
    console.error(error);
    sourceImage = null;
    setStatus("图片读取失败，请换一张图");
  }
});

playButton.addEventListener("click", playPreview);
exportButton.addEventListener("click", exportLivePackage);
resetButton.addEventListener("click", () => {
  sourceImage = null;
  fileInput.value = "";
  cancelAnimationFrame(animationHandle);
  ctx.fillStyle = "#22201e";
  ctx.fillRect(0, 0, renderSize.width, renderSize.height);
  stage.dataset.state = "empty";
  playButton.disabled = true;
  exportButton.disabled = true;
  resetButton.disabled = true;
  setStatus("等待放入图片");
});

ctx.fillStyle = "#22201e";
ctx.fillRect(0, 0, renderSize.width, renderSize.height);
