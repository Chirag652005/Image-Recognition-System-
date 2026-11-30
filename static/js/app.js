const form = document.getElementById("uploadForm");
const input = document.getElementById("imageInput");
const dropZone = document.getElementById("dropZone");
const previewWrap = document.getElementById("previewWrap");
const previewImage = document.getElementById("previewImage");
const analyzeButton = document.getElementById("analyzeButton");
const buttonText = analyzeButton.querySelector(".button-text");
const loader = analyzeButton.querySelector(".loader");
const errorMessage = document.getElementById("errorMessage");
const emptyState = document.getElementById("emptyState");
const resultsContent = document.getElementById("resultsContent");

let selectedFile = null;
let previewUrl = null;

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.hidden = true;
  errorMessage.textContent = "";
}

function setFile(file) {
  clearError();
  if (!file) return;
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    showError("Please select a PNG, JPG, JPEG, or WEBP image.");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showError("Image is too large. Maximum file size is 10 MB.");
    return;
  }

  selectedFile = file;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  previewImage.src = previewUrl;
  document.getElementById("fileName").textContent = file.name;
  document.getElementById("fileSize").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB · Ready to analyze`;
  dropZone.hidden = true;
  previewWrap.hidden = false;
  analyzeButton.disabled = false;
}

input.addEventListener("change", () => setFile(input.files[0]));

["dragenter", "dragover"].forEach(eventName => {
  dropZone.addEventListener(eventName, event => {
    event.preventDefault();
    dropZone.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach(eventName => {
  dropZone.addEventListener(eventName, event => {
    event.preventDefault();
    dropZone.classList.remove("dragover");
  });
});
dropZone.addEventListener("drop", event => setFile(event.dataTransfer.files[0]));

document.getElementById("removeImage").addEventListener("click", () => {
  selectedFile = null;
  input.value = "";
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  previewWrap.hidden = true;
  dropZone.hidden = false;
  analyzeButton.disabled = true;
  clearError();
});

function renderResults(data) {
  emptyState.hidden = true;
  resultsContent.hidden = false;
  document.getElementById("resultImage").src = data.image_url;
  document.getElementById("bestLabel").textContent = data.best_match.label;
  document.getElementById("bestConfidence").textContent = `${data.best_match.confidence}%`;
  document.getElementById("bestMeter").style.width = `${data.best_match.confidence}%`;

  const list = document.getElementById("predictionList");
  list.innerHTML = "";
  data.predictions.slice(1).forEach(item => {
    const row = document.createElement("div");
    row.className = "prediction-row";
    const name = document.createElement("div");
    name.className = "prediction-name";
    name.textContent = item.label;
    const value = document.createElement("div");
    value.className = "prediction-value";
    value.textContent = `${item.confidence}%`;
    const bar = document.createElement("div");
    bar.className = "prediction-bar";
    const fill = document.createElement("span");
    fill.style.width = `${item.confidence}%`;
    bar.appendChild(fill);
    row.append(name, value, bar);
    list.appendChild(row);
  });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!selectedFile) return;
  clearError();
  analyzeButton.disabled = true;
  buttonText.hidden = true;
  loader.hidden = false;

  const body = new FormData();
  body.append("image", selectedFile);

  try {
    const response = await fetch("/predict", { method: "POST", body });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Something went wrong.");
    renderResults(data);
  } catch (error) {
    showError(error.message || "Could not connect to the server. Please try again.");
  } finally {
    analyzeButton.disabled = false;
    buttonText.hidden = false;
    loader.hidden = true;
  }
});
