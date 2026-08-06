/**
 * Screen Snip OCR - Frontend Application
 * Captures screen, lets user select area, sends to API for OCR.
 */

// ============ Configuration ============
const API_URL = "https://knfug2kooh.execute-api.us-east-1.amazonaws.com/prod/extract"; // Set after deploy, e.g. "https://xxx.execute-api.us-east-1.amazonaws.com/prod/extract"

// ============ DOM Elements ============
const btnCapture = document.getElementById("btn-capture");
const btnNew = document.getElementById("btn-new");
const btnCopy = document.getElementById("btn-copy");
const btnDeleteLine = document.getElementById("btn-delete-line");
const btnClear = document.getElementById("btn-clear");
const previewImage = document.getElementById("preview-image");
const placeholderText = document.getElementById("placeholder-text");
const extractedText = document.getElementById("extracted-text");
const loadingOverlay = document.getElementById("loading-overlay");
const selectionOverlay = document.getElementById("selection-overlay");
const selectionCanvas = document.getElementById("selection-canvas");
const historyList = document.getElementById("history-list");

// ============ State ============
let isSelecting = false;
let selectionStart = { x: 0, y: 0 };
let capturedFrameCanvas = null;

// Ensure loading overlay is hidden on page load
loadingOverlay.hidden = true;

// ============ Screen Capture ============

btnCapture.addEventListener("click", startCapture);
btnNew.addEventListener("click", startCapture);

// ============ File Upload (works without HTTPS) ============
const btnUpload = document.getElementById("btn-upload");
btnUpload.addEventListener("change", handleFileUpload);

function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
        const base64 = event.target.result;
        showPreview(base64);
        sendToApi(base64);
    };
    reader.readAsDataURL(file);
    // Reset input so same file can be selected again
    e.target.value = "";
}

async function startCapture() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        alert("La captura de pantalla requiere HTTPS. Usá el botón 'Subir imagen' para seleccionar un screenshot.");
        return;
    }
    try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
        });

        // Grab a single frame
        const track = stream.getVideoTracks()[0];
        const imageCapture = new ImageCapture(track);

        // Small delay to ensure frame is ready
        await new Promise((r) => setTimeout(r, 200));

        const bitmap = await imageCapture.grabFrame();
        track.stop(); // Stop sharing immediately

        // Draw frame to an offscreen canvas
        capturedFrameCanvas = document.createElement("canvas");
        capturedFrameCanvas.width = bitmap.width;
        capturedFrameCanvas.height = bitmap.height;
        const ctx = capturedFrameCanvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();

        // Show selection overlay
        showSelectionOverlay();
    } catch (err) {
        if (err.name !== "AbortError" && err.name !== "NotAllowedError") {
            console.error("Capture failed:", err);
            alert("Error al capturar la pantalla: " + err.message);
        }
    }
}

// ============ Area Selection ============

function showSelectionOverlay() {
    selectionOverlay.hidden = false;
    const ctx = selectionCanvas.getContext("2d");

    // Size canvas to viewport
    selectionCanvas.width = window.innerWidth;
    selectionCanvas.height = window.innerHeight;

    // Draw the captured frame scaled to viewport
    ctx.drawImage(
        capturedFrameCanvas,
        0, 0,
        selectionCanvas.width,
        selectionCanvas.height
    );

    // Dim overlay
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(0, 0, selectionCanvas.width, selectionCanvas.height);

    isSelecting = false;
}

selectionCanvas.addEventListener("mousedown", onSelectionStart);
selectionCanvas.addEventListener("mousemove", onSelectionMove);
selectionCanvas.addEventListener("mouseup", onSelectionEnd);

// Keyboard escape to cancel
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !selectionOverlay.hidden) {
        selectionOverlay.hidden = true;
        isSelecting = false;
    }
});

function onSelectionStart(e) {
    isSelecting = true;
    selectionStart = { x: e.clientX, y: e.clientY };
}

function onSelectionMove(e) {
    if (!isSelecting) return;

    const ctx = selectionCanvas.getContext("2d");
    const w = selectionCanvas.width;
    const h = selectionCanvas.height;

    // Redraw frame + dim
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(capturedFrameCanvas, 0, 0, w, h);
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(0, 0, w, h);

    // Draw clear rectangle (selected area)
    const rect = getSelectionRect(selectionStart, { x: e.clientX, y: e.clientY });
    ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
    ctx.drawImage(
        capturedFrameCanvas,
        // Source: map viewport coords back to full image
        (rect.x / w) * capturedFrameCanvas.width,
        (rect.y / h) * capturedFrameCanvas.height,
        (rect.w / w) * capturedFrameCanvas.width,
        (rect.h / h) * capturedFrameCanvas.height,
        // Destination
        rect.x, rect.y, rect.w, rect.h
    );

    // Border around selection
    ctx.strokeStyle = "#d4768a";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.setLineDash([]);
}

function onSelectionEnd(e) {
    if (!isSelecting) return;
    isSelecting = false;
    selectionOverlay.hidden = true;

    const rect = getSelectionRect(selectionStart, { x: e.clientX, y: e.clientY });

    // Minimum selection size
    if (rect.w < 10 || rect.h < 10) return;

    // Crop from the original full-resolution captured frame
    const scaleX = capturedFrameCanvas.width / selectionCanvas.width;
    const scaleY = capturedFrameCanvas.height / selectionCanvas.height;

    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = Math.round(rect.w * scaleX);
    cropCanvas.height = Math.round(rect.h * scaleY);

    const cropCtx = cropCanvas.getContext("2d");
    cropCtx.drawImage(
        capturedFrameCanvas,
        Math.round(rect.x * scaleX),
        Math.round(rect.y * scaleY),
        cropCanvas.width,
        cropCanvas.height,
        0, 0,
        cropCanvas.width,
        cropCanvas.height
    );

    // Get base64 PNG
    const base64 = cropCanvas.toDataURL("image/png");

    // Show preview
    showPreview(base64);

    // Send to API
    sendToApi(base64);
}

function getSelectionRect(start, end) {
    return {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        w: Math.abs(end.x - start.x),
        h: Math.abs(end.y - start.y),
    };
}

// ============ Preview ============

function showPreview(dataUrl) {
    previewImage.src = dataUrl;
    previewImage.hidden = false;
    placeholderText.hidden = true;
}

// ============ API Integration ============

async function sendToApi(base64Image) {
    if (!API_URL) {
        extractedText.value = "[Error] API_URL no configurada. Actualiza app.js con la URL del endpoint.";
        return;
    }

    showLoading(true);

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: base64Image }),
        });

        const data = await response.json();

        if (!response.ok) {
            extractedText.value = `[Error ${response.status}] ${data.error || "Error desconocido"}`;
            return;
        }

        extractedText.value = data.text || "(No se detectó texto)";

        // Save to history
        saveToHistory(data.text, base64Image);
    } catch (err) {
        extractedText.value = `[Error de red] ${err.message}`;
    } finally {
        showLoading(false);
    }
}

function showLoading(show) {
    loadingOverlay.hidden = !show;
}

// ============ Text Actions ============

btnCopy.addEventListener("click", () => {
    if (extractedText.value) {
        navigator.clipboard.writeText(extractedText.value);
    }
});

btnDeleteLine.addEventListener("click", () => {
    const lines = extractedText.value.split("\n");
    const pos = extractedText.selectionStart;
    let charCount = 0;
    let lineIndex = 0;

    for (let i = 0; i < lines.length; i++) {
        charCount += lines[i].length + 1; // +1 for \n
        if (charCount > pos) {
            lineIndex = i;
            break;
        }
    }

    lines.splice(lineIndex, 1);
    extractedText.value = lines.join("\n");
});

btnClear.addEventListener("click", () => {
    extractedText.value = "";
});

// ============ History (localStorage) ============

const HISTORY_KEY = "screen-snip-ocr-history";

function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
        return [];
    }
}

function saveToHistory(text, imageDataUrl) {
    const history = getHistory();
    const entry = {
        id: Date.now(),
        timestamp: new Date().toLocaleString(),
        text: text,
        image: imageDataUrl,
    };

    history.unshift(entry);

    // Keep last 20 entries
    if (history.length > 20) history.pop();

    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const history = getHistory();
    historyList.innerHTML = "";

    history.forEach((entry) => {
        const li = document.createElement("li");
        li.textContent = `${entry.timestamp} — ${entry.text.substring(0, 30) || "(vacío)"}`;
        li.title = entry.text.substring(0, 100);
        li.addEventListener("click", () => loadHistoryEntry(entry));
        historyList.appendChild(li);
    });
}

function loadHistoryEntry(entry) {
    extractedText.value = entry.text;
    if (entry.image) {
        showPreview(entry.image);
    }

    // Highlight active item
    document.querySelectorAll("#history-list li").forEach((li) => li.classList.remove("active"));
    event.currentTarget.classList.add("active");
}

// Initialize history on load
renderHistory();

