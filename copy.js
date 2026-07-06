const statusEl = document.getElementById("status");
const copyBtn = document.getElementById("copy");
const preview = document.getElementById("preview");

let dataUrl = "";

copyBtn.addEventListener("click", () => copyCurrentImage(false));

init();

async function init() {
  const data = await chrome.runtime.sendMessage({ type: "WQF_GET_CAPTURED_IMAGE" });
  dataUrl = data && data.dataUrl || "";

  if (!dataUrl) {
    setStatus("Khong tim thay anh vua chup.");
    return;
  }

  preview.src = dataUrl;
  await copyCurrentImage(true);
}

async function copyCurrentImage(autoClose) {
  try {
    if (!document.hasFocus()) {
      window.focus();
      await delay(120);
    }

    const blob = await (await fetch(dataUrl)).blob();
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blob })
    ]);

    setStatus("Da copy anh vao bang tam.");
    if (autoClose) {
      await delay(650);
      window.close();
    }
  } catch (error) {
    setStatus(`Chua copy duoc: ${String(error && error.message || error)}`);
  }
}

function setStatus(text) {
  statusEl.textContent = text;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
