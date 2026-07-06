let latestScreenshotDataUrl = "";
let latestScreenshotCreatedAt = 0;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "WQF_CAPTURE_VISIBLE_TAB_ONLY") {
    captureVisibleTab(sender)
      .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }

  if (message.type === "WQF_COPY_CAPTURED_IMAGE") {
    openCopyWindow(message.dataUrl)
      .then(() => sendResponse({ ok: true, mode: "popup" }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }

  if (message.type === "WQF_CAPTURE_FULL_PAGE_AND_COPY") {
    captureFullPageWithDebugger(sender)
      .then((dataUrl) => openCopyWindow(dataUrl))
      .then(() => sendResponse({ ok: true, mode: "popup" }))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }

  if (message.type === "WQF_GET_CAPTURED_IMAGE") {
    sendResponse({
      ok: Boolean(latestScreenshotDataUrl),
      dataUrl: latestScreenshotDataUrl,
      createdAt: latestScreenshotCreatedAt
    });
    return false;
  }

  return false;
});

async function openCopyWindow(dataUrl) {
  if (!dataUrl) throw new Error("Khong co anh de copy");

  latestScreenshotDataUrl = dataUrl;
  latestScreenshotCreatedAt = Date.now();

  await chrome.windows.create({
    url: chrome.runtime.getURL("copy.html"),
    type: "popup",
    focused: true,
    width: 360,
    height: 220
  });
}

function captureVisibleTab(sender) {
  return new Promise((resolve, reject) => {
    const windowId = sender.tab && sender.tab.windowId;
    chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!dataUrl) {
        reject(new Error("Khong chup duoc man hinh"));
        return;
      }
      resolve(dataUrl);
    });
  });
}

async function captureFullPageWithDebugger(sender) {
  const tabId = sender.tab && sender.tab.id;
  if (!tabId) throw new Error("Khong tim thay tab de chup");

  const target = { tabId };
  let attached = false;

  try {
    await debuggerAttach(target);
    attached = true;
    await debuggerCommand(target, "Page.enable");
    await debuggerCommand(target, "Runtime.evaluate", {
      expression: "window.scrollTo(0, 0);",
      awaitPromise: false
    });

    const metrics = await debuggerCommand(target, "Page.getLayoutMetrics");
    const contentSize = metrics && metrics.contentSize;
    if (!contentSize || !contentSize.width || !contentSize.height) {
      throw new Error("Khong lay duoc kich thuoc trang");
    }

    const maxHeight = 30000;
    const height = Math.min(Math.ceil(contentSize.height), maxHeight);
    const width = Math.ceil(contentSize.width);
    await debuggerCommand(target, "Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: width,
      screenHeight: height
    });
    await delay(250);

    const result = await debuggerCommand(target, "Page.captureScreenshot", {
      format: "png",
      fromSurface: true
    });

    if (!result || !result.data) throw new Error("Khong chup duoc toan trang");
    return `data:image/png;base64,${result.data}`;
  } finally {
    if (attached) {
      try {
        await debuggerCommand(target, "Emulation.clearDeviceMetricsOverride");
      } catch (_) {
        // Ignore cleanup errors after capture.
      }
    }
    if (attached) {
      try {
        await debuggerDetach(target);
      } catch (_) {
        // Ignore detach errors after capture.
      }
    }
  }
}

function debuggerAttach(target) {
  return new Promise((resolve, reject) => {
    chrome.debugger.attach(target, "1.3", () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function debuggerDetach(target) {
  return new Promise((resolve, reject) => {
    chrome.debugger.detach(target, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function debuggerCommand(target, method, params) {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand(target, method, params || {}, (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result);
    });
  });
}
