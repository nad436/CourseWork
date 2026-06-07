const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
const MAX_UNDO_STATES = 5;
const canvasStack = document.getElementById("canvasStack");
const layersList = document.getElementById("layersList");
const brushSizeInput = document.getElementById("brushSize");
const sizeVal = document.getElementById("sizeVal");
const colorPreview = document.getElementById("colorPreview");
const layerOpacityInput = document.getElementById("layerOpacity");
const opacityVal = document.getElementById("opacityVal");
const hexInput = document.getElementById("hexInput");
let layers = [];
let activeLayer = null;
let currentTool = 'brush';
let currentColor = { r: 0, g: 0, b: 0 };
let currentHue = 0;
let drawing = false;
let lastX = 0;
let lastY = 0;
let undoStack = [];

function initLayers() {
  addLayer("Background");
  addLayer("Layer 1");
  undoStack = [];
  updateUndoButtonState();
  updateHexInputUI();
  drawHueSlider();
  drawColorSquare();
}

function saveState() {
  const state = {
    activeLayerId: activeLayer ? activeLayer.id : null,
    layersData: layers.map(l => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      opacity: l.opacity,
      imageSrc: l.canvas.toDataURL()
    }))
  };
  undoStack.push(state);
  if (undoStack.length > MAX_UNDO_STATES) {
    undoStack.shift();
  }
  updateUndoButtonState();
}

function undo() {
  if (undoStack.length === 0) return;
  const prevState = undoStack.pop();
  layers.forEach(l => canvasStack.removeChild(l.canvas));
  layers = [];
  const loadPromises = prevState.layersData.map((lData) => {
    return new Promise((resolve) => {
      const newCanvas = document.createElement("canvas");
      newCanvas.width = CANVAS_WIDTH;
      newCanvas.height = CANVAS_HEIGHT;
      canvasStack.appendChild(newCanvas);
      const newCtx = newCanvas.getContext("2d");
      newCtx.lineCap = "round";
      newCtx.lineJoin = "round";
      const img = new Image();
      img.onload = () => {
        newCtx.drawImage(img, 0, 0);
        resolve();
      };
      img.src = lData.imageSrc;
      layers.push({
        id: lData.id,
        canvas: newCanvas,
        ctx: newCtx,
        visible: lData.visible,
        opacity: lData.opacity,
        name: lData.name
      });
    });
  });
  Promise.all(loadPromises).then(() => {
    refreshZIndexes();
    updateLayersUI();
    const layerToSelect = layers.find(l => l.id === prevState.activeLayerId) || layers[0];
    if (layerToSelect) {
      selectLayer(layerToSelect.id);
    }
    updateUndoButtonState();
  });
}

function updateUndoButtonState() {
  const undoBtn = document.getElementById("undoBtn");
  if (undoStack.length === 0) {
    undoBtn.style.opacity = "0.5";
    undoBtn.style.cursor = "not-allowed";
  } else {
    undoBtn.style.opacity = "1";
    undoBtn.style.cursor = "pointer";
  }
}

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
    return;
  }
  if (document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text') return;
  const key = e.key.toLowerCase();
  if (key === 'b') setTool('brush');
  if (key === 'e') setTool('eraser');
  if (key === 'g') setTool('bucket');
  if (key === 'i') setTool('picker');
});

function addLayer(name = null) {
  const layerId = Date.now();
  const layerName = name || `Layer ${layers.length + 1}`;
  const newCanvas = document.createElement("canvas");
  newCanvas.width = CANVAS_WIDTH;
  newCanvas.height = CANVAS_HEIGHT;
  const newCtx = newCanvas.getContext("2d");
  newCtx.lineCap = "round";
  newCtx.lineJoin = "round";
  canvasStack.appendChild(newCanvas);
  const layerObj = { id: layerId, canvas: newCanvas, ctx: newCtx, visible: true, opacity: 100, name: layerName };
  layers.unshift(layerObj);
  refreshZIndexes();
  updateLayersUI();
  selectLayer(layerId);
}

function addLayerWithHistory() {
  saveState();
  addLayer();
}

function refreshZIndexes() {
  const total = layers.length;
  layers.forEach((layer, index) => {
    layer.canvas.style.zIndex = total - index;
    layer.canvas.classList.remove("base-bg");
    layer.canvas.style.display = layer.visible ? "block" : "none";
    layer.canvas.style.opacity = (layer.opacity / 100).toString();
  });
  if (total > 0) {
    layers[total - 1].canvas.classList.add("base-bg");
  }
}

function updateLayersUI() {
  layersList.innerHTML = "";
  layers.forEach((layer, index) => {
    const item = document.createElement("div");
    item.className = `layer-item ${activeLayer && activeLayer.id === layer.id ? 'active' : ''}`;
    item.onclick = () => selectLayer(layer.id);
    const nameSpan = document.createElement("span");
    nameSpan.className = "layer-name";
    nameSpan.textContent = `${layer.name} (${layer.opacity}%)`;
    const controlsDiv = document.createElement("div");
    controlsDiv.className = "layer-controls";
    if (index > 0) {
      const upBtn = document.createElement("button");
      upBtn.textContent = "▲";
      upBtn.onclick = (e) => { e.stopPropagation(); saveState(); moveLayer(layer.id, -1); };
      controlsDiv.appendChild(upBtn);
    }
    if (index < layers.length - 1) {
      const downBtn = document.createElement("button");
      downBtn.textContent = "▼";
      downBtn.onclick = (e) => { e.stopPropagation(); saveState(); moveLayer(layer.id, 1); };
      controlsDiv.appendChild(downBtn);
    }
    const visBtn = document.createElement("button");
    visBtn.textContent = layer.visible ? "👁" : "❌";
    visBtn.onclick = (e) => { e.stopPropagation(); saveState(); toggleLayerVisibility(layer.id); };
    controlsDiv.appendChild(visBtn);
    const delBtn = document.createElement("button");
    delBtn.className = "delete-btn";
    delBtn.textContent = "🗑";
    delBtn.onclick = (e) => { e.stopPropagation(); deleteLayer(layer.id); };
    controlsDiv.appendChild(delBtn);
    item.appendChild(nameSpan);
    item.appendChild(controlsDiv);
    layersList.appendChild(item);
  });
}

function moveLayer(id, direction) {
  const index = layers.findIndex(l => l.id === id);
  if (index === -1) return;
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= layers.length) return;
  const temp = layers[index];
  layers[index] = layers[newIndex];
  layers[newIndex] = temp;
  refreshZIndexes();
  updateLayersUI();
}

function deleteLayer(id) {
  if (layers.length <= 1) {
    alert("Cannot delete the only remaining layer!");
    return;
  }
  const index = layers.findIndex(l => l.id === id);
  if (index === -1) return;
  if (confirm(`Permanently delete layer "${layers[index].name}"?`)) {
    saveState();
    canvasStack.removeChild(layers[index].canvas);
    layers.splice(index, 1);
    if (activeLayer && activeLayer.id === id) {
      const nextActiveIndex = index >= layers.length ? layers.length - 1 : index;
      activeLayer = layers[nextActiveIndex];
    }
    refreshZIndexes();
    updateLayersUI();
    updateContextSettings();
    setupCanvasEvents();
  }
}

function selectLayer(id) {
  activeLayer = layers.find(l => l.id === id);
  if (activeLayer) {
    layerOpacityInput.value = activeLayer.opacity;
    opacityVal.textContent = activeLayer.opacity;
  }
  updateLayersUI();
  updateContextSettings();
  setupCanvasEvents();
}

function toggleLayerVisibility(id) {
  const layer = layers.find(l => l.id === id);
  if (layer) {
    layer.visible = !layer.visible;
    layer.canvas.style.display = layer.visible ? "block" : "none";
    updateLayersUI();
  }
}

function updateContextSettings() {
  if (!activeLayer) return;
  const ctx = activeLayer.ctx;
  ctx.lineWidth = brushSizeInput.value;
  if (currentTool === 'eraser') {
    ctx.globalCompositeOperation = "destination-out";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = `rgb(${currentColor.r},${currentColor.g},${currentColor.b})`;
  }
}

function clearActiveLayer() {
  if (activeLayer && confirm(`Completely clear "${activeLayer.name}"?`)) {
    saveState();
    activeLayer.ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }
}

layerOpacityInput.addEventListener("input", (e) => {
  if (!activeLayer) return;
  const val = e.target.value;
  activeLayer.opacity = parseInt(val);
  opacityVal.textContent = val;
  activeLayer.canvas.style.opacity = (val / 100).toString();
  const activeItemName = layersList.querySelector('.layer-item.active .layer-name');
  if (activeItemName) {
    activeItemName.textContent = `${activeLayer.name} (${val}%)`;
  }
});
layerOpacityInput.addEventListener("change", () => {
  saveState();
});

function exportImage() {
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = CANVAS_WIDTH;
  exportCanvas.height = CANVAS_HEIGHT;
  const eCtx = exportCanvas.getContext("2d");
  eCtx.fillStyle = "#ffffff";
  eCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible) continue;
    eCtx.globalAlpha = layer.opacity / 100;
    eCtx.drawImage(layer.canvas, 0, 0);
  }
  const link = document.createElement("a");
  link.download = "drawing-app-export.png";
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
}

function setTool(tool) {
  currentTool = tool;
  document.getElementById("brushBtn").classList.remove("active");
  document.getElementById("eraserBtn").classList.remove("active");
  document.getElementById("bucketBtn").classList.remove("active");
  document.getElementById("pickerBtn").classList.remove("active");
  if (tool === 'brush') document.getElementById("brushBtn").classList.add("active");
  if (tool === 'eraser') document.getElementById("eraserBtn").classList.add("active");
  if (tool === 'bucket') document.getElementById("bucketBtn").classList.add("active");
  if (tool === 'picker') document.getElementById("pickerBtn").classList.add("active");
  updateContextSettings();
}

function setupCanvasEvents() {
  canvasStack.onmousedown = (e) => {
    if (!activeLayer || !activeLayer.visible) return;
    const rect = canvasStack.getBoundingClientRect();
    const x = Math.floor(e.clientX - rect.left);
    const y = Math.floor(e.clientY - rect.top);
    if (currentTool === 'bucket') {
      saveState();
      floodFill(activeLayer.ctx, x, y, currentColor);
    } else if (currentTool === 'picker') {
      pickColorFromCanvas(x, y);
    } else {
      saveState();
      drawing = true;
      [lastX, lastY] = [x, y];
    }
  };
  canvasStack.onmousemove = (e) => {
    if (!drawing || !activeLayer) return;
    const rect = canvasStack.getBoundingClientRect();
    const x = Math.floor(e.clientX - rect.left);
    const y = Math.floor(e.clientY - rect.top);
    const ctx = activeLayer.ctx;
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(x, y);
    ctx.stroke();
    [lastX, lastY] = [x, y];
  };
  window.onmouseup = () => drawing = false;
  canvasStack.onmouseleave = () => drawing = false;
}

function pickColorFromCanvas(x, y) {
  let foundColor = { r: 255, g: 255, b: 255 };
  for (let i = 0; i < layers.length; i++) {
    if (!layers[i].visible) continue;
    const pixel = layers[i].ctx.getImageData(x, y, 1, 1).data;
    if (pixel[3] > 10) {
      foundColor = { r: pixel[0], g: pixel[1], b: pixel[2] };
      break;
    }
  }
  setColor(foundColor);
}

function floodFill(ctx, startX, startY, fillColor) {
  const imageData = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const data = imageData.data;
  const targetIdx = (startY * CANVAS_WIDTH + startX) * 4;
  const targetR = data[targetIdx];
  const targetG = data[targetIdx + 1];
  const targetB = data[targetIdx + 2];
  const targetA = data[targetIdx + 3];
  if (targetR === fillColor.r && targetG === fillColor.g && targetB === fillColor.b && targetA === 255) return;
  const queue = [[startX, startY]];
  while (queue.length > 0) {
    const [cx, cy] = queue.pop();
    const idx = (cy * CANVAS_WIDTH + cx) * 4;
    if (data[idx] === targetR && data[idx + 1] === targetG && data[idx + 2] === targetB && data[idx + 3] === targetA) {
      data[idx] = fillColor.r;
      data[idx + 1] = fillColor.g;
      data[idx + 2] = fillColor.b;
      data[idx + 3] = 255;
      if (cx > 0) queue.push([cx - 1, cy]);
      if (cx < CANVAS_WIDTH - 1) queue.push([cx + 1, cy]);
      if (cy > 0) queue.push([cx, cy - 1]);
      if (cy < CANVAS_HEIGHT - 1) queue.push([cx, cy + 1]);
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

brushSizeInput.addEventListener("input", (e) => {
  sizeVal.textContent = e.target.value;
  updateContextSettings();
});

const square = document.getElementById("colorSquare");
const sctx = square.getContext("2d");
const hueSlider = document.getElementById("hueSlider");
const hctx = hueSlider.getContext("2d");

function drawHueSlider() {
  const gradient = hctx.createLinearGradient(0, 0, 0, hueSlider.height);
  for (let i = 0; i <= 360; i += 10) {
    gradient.addColorStop(i / 360, `hsl(${i}, 100%, 50%)`);
  }
  hctx.fillStyle = gradient;
  hctx.fillRect(0, 0, hueSlider.width, hueSlider.height);
}

function drawColorSquare() {
  sctx.fillStyle = `hsl(${currentHue}, 100%, 50%)`;
  sctx.fillRect(0, 0, square.width, square.height);
  const whiteGrad = sctx.createLinearGradient(0, 0, square.width, 0);
  whiteGrad.addColorStop(0, "rgba(255,255,255,1)");
  whiteGrad.addColorStop(1, "rgba(255,255,255,0)");
  sctx.fillStyle = whiteGrad;
  sctx.fillRect(0, 0, square.width, square.height);
  const blackGrad = sctx.createLinearGradient(0, square.height, 0, 0);
  blackGrad.addColorStop(0, "rgba(0,0,0,1)");
  blackGrad.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = blackGrad;
  sctx.fillRect(0, 0, square.width, square.height);
}

function setColor(rgbObj) {
  currentColor = rgbObj;
  colorPreview.style.backgroundColor = `rgb(${currentColor.r}, ${currentColor.g}, ${currentColor.b})`;
  updateHexInputUI();
  updateContextSettings();
}

function updateHexInputUI() {
  const toHex = (c) => c.toString(16).padStart(2, "0");
  hexInput.value = `#${toHex(currentColor.r)}${toHex(currentColor.g)}${toHex(currentColor.b)}`.toUpperCase();
}

function pickHue(e) {
  const rect = hueSlider.getBoundingClientRect();
  const y = Math.max(0, Math.min(hueSlider.height - 1, e.clientY - rect.top));
  currentHue = Math.floor((y / hueSlider.height) * 360);
  drawColorSquare();
  pickSquareColor(e, true);
}

function pickSquareColor(e, useLastPos = false) {
  const rect = square.getBoundingClientRect();
  let x, y;
  if (useLastPos && window.lastSquareX !== undefined) {
    x = window.lastSquareX;
    y = window.lastSquareY;
  } else {
    x = Math.max(0, Math.min(square.width - 1, e.clientX - rect.left));
    y = Math.max(0, Math.min(square.height - 1, e.clientY - rect.top));
    window.lastSquareX = x;
    window.lastSquareY = y;
  }
  const pixel = sctx.getImageData(x, y, 1, 1).data;
  setColor({ r: pixel[0], g: pixel[1], b: pixel[2] });
}

hueSlider.addEventListener("mousedown", (e) => { pickHue(e); setTool('brush'); });
hueSlider.addEventListener("mousemove", (e) => { if (e.buttons === 1) pickHue(e); });
square.addEventListener("mousedown", (e) => { pickSquareColor(e); setTool('brush'); });
square.addEventListener("mousemove", (e) => { if (e.buttons === 1) pickSquareColor(e); });

hexInput.addEventListener("input", (e) => {
  let val = e.target.value.trim();
  if (!val.startsWith("#")) {
    val = "#" + val;
  }
  const regShort = /^#([0-9a-fA-F]{3})$/;
  const regLong = /^#([0-9a-fA-F]{6})$/;
  let rgb = null;
  if (regLong.test(val)) {
    rgb = {
      r: parseInt(val.substring(1, 3), 16),
      g: parseInt(val.substring(3, 5), 16),
      b: parseInt(val.substring(5, 7), 16)
    };
  } else if (regShort.test(val)) {
    const r = val.substring(1, 2);
    const g = val.substring(2, 3);
    const b = val.substring(3, 4);
    rgb = {
      r: parseInt(r + r, 16),
      g: parseInt(g + g, 16),
      b: parseInt(b + b, 16)
    };
  }
  if (rgb) {
    currentColor = rgb;
    colorPreview.style.backgroundColor = `rgb(${currentColor.r}, ${currentColor.g}, ${currentColor.b})`;
    updateContextSettings();
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    currentHue = Math.floor(hsv.h * 360);
    drawColorSquare();
  }
});

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, v = max;
  const d = max - min;
  s = max === 0 ? 0 : d / max;
  if (max === min) {
    h = 0;
  } else {
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h, s, v };
}

initLayers();