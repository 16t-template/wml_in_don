(function () {
  "use strict";

  const APP_ID = "wameli-quick-filter";
  const ADD_PROGRAM_ID = "wameli-add-order-programs";
  const STORAGE_KEY = "wameliQuickFilterPrograms";
  const LEGACY_STORAGE_KEY = "wameliQuickFilterFavorites";
  const COLLAPSED_KEY = "wameliQuickFilterCollapsed";
  const PROGRAM_GROUP_KEY = "wameliQuickFilterProgramGroup";
  const ADD_ORDER_PROGRAM_KEY = "addOrder";
  const MODULES = [
    { key: "exports", names: ["xuat kho don hang", "xuat kho"] },
    { key: "orders", names: ["don hang"] }
  ];

  const QUICK_RANGES = [
    { label: "Hom nay", days: 0 },
    { label: "Hom qua", days: -1 },
    { label: "7 ngay", days: -6 },
    { label: "Thang nay", month: true }
  ];

  const QUICK_HOURS = ["8", "9", "10", "11", "13", "14", "15", "16", "17"];
  const QUICK_SELECT_LIMIT = 10;
  const SELECT_FILTERS = [
    { key: "warehouse", label: "Kho", hints: ["kho", "warehouse"] },
    { key: "platform", label: "San", hints: ["san", "platform", "channel"] }
  ];
  const STATUS_FILTER = { key: "status", label: "Trang thai", hints: ["trang thai", "status"] };
  const SELECT_OPTION_ORDER = {
    platform: ["shopee", "ticktok", "tiktok", "best", "don ngoai", "viettel", "lazada"]
  };

  let renderTimer = null;

  init();

  function init() {
    renderWhenReady();
    executeAutomation();
    new MutationObserver(scheduleRender).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function doTichIn() {
    const panel = document.getElementById(APP_ID);
    if (panel) {
      const copyTextBtn = panel.querySelector(".wqf-copy-text");
      if (copyTextBtn) copyTextBtn.click();
      
      setTimeout(() => {
        const copyShotBtn = panel.querySelector(".wqf-copy-shot");
        if (copyShotBtn) copyShotBtn.click();
      }, 500);
    }

    setTimeout(() => {
      const checkAll = document.querySelector('label[for="checkAll_box"]') || document.getElementById('checkAll_box');
      if (checkAll && !checkAll.checked) checkAll.click();
      setTimeout(() => {
        const printBtn = document.querySelector('a.toolbar[onclick*="prints"]') || document.querySelector('a[onclick*="prints"]');
        if (printBtn) {
          printBtn.click();
        } else {
          const script = document.createElement('script');
          script.textContent = "if (typeof submitbutton === 'function') submitbutton('prints');";
          document.body.appendChild(script);
          script.remove();
        }
      }, 3000);
    }, 2500);
  }

  function checkProgramSchedules() {
    if (window.wqfScheduleExecuting) return;
    const now = new Date();
    const currentHHMM = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    const todayStr = now.getFullYear() + '-' + (now.getMonth()+1) + '-' + now.getDate();
    const runKey = `wqfRun_${todayStr}_${currentHHMM}`;
    
    const savedPrograms = document.querySelectorAll('.wqf-program-item');
    for (const item of savedPrograms) {
      const progId = item.dataset.id;
      if (!progId) continue;
      const isEnabled = localStorage.getItem(`wqfProgEnable_${progId}`) === "1";
      if (!isEnabled) continue;
      const scheduledTime = localStorage.getItem(`wqfProgTime_${progId}`);
      if (scheduledTime && scheduledTime === currentHHMM) {
        const lastRun = localStorage.getItem(`wqfProgLastRun_${progId}`);
        if (lastRun !== runKey) {
          window.wqfScheduleExecuting = true;
          localStorage.setItem(`wqfProgLastRun_${progId}`, runKey);
          sessionStorage.setItem('wqfPendingTichIn', '1');
          const applyBtn = item.querySelector('.wqf-program');
          if (applyBtn) {
             applyBtn.click();
             return;
          }
        }
      }
    }
  }

  function executeAutomation() {
    if (window.wqfAutomationExecuted) return;
    window.wqfAutomationExecuted = true;
    
    if (sessionStorage.getItem('wqfPendingTichIn') === '1') {
      sessionStorage.removeItem('wqfPendingTichIn');
      setTimeout(doTichIn, 1000);
    }
  
    setInterval(checkProgramSchedules, 10000);
    setInterval(checkAutoReadOrders, 5000);

    const autoSearchInterval = parseInt(localStorage.getItem('wqfAutoSearchInterval') || "0", 10);
    if (autoSearchInterval > 0) {
      setInterval(() => {
        const form = findFilterForm();
        if (form) {
           submitSearch(form);
        } else {
           const btn = document.querySelector('button[type="submit"]') || document.querySelector('button.btn-primary');
           if (btn) btn.click();
        }
      }, autoSearchInterval * 60 * 1000);
    }
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderWhenReady, 250);
  }

  function renderWhenReady() {
    enhancePrintHistoryDownloads();
    enhanceAddOrderButtons();
    enhancePdfButtons();

    const module = detectModule();
    if (!module) {
      removePanel();
      return;
    }

    const form = findFilterForm();
    if (!form) {
      removePanel();
      return;
    }

    renderInlineStatusButtons(form);
    
    const oldPanel = document.getElementById(APP_ID);
    if (oldPanel && oldPanel.dataset.module === module.key && oldPanel.dataset.anchor === getAnchorSignature(form)) {
      updatePanelForModule(oldPanel, module);
      setupAutoReadOrdersUI();
      return;
    }

    removePanel();
    form.insertAdjacentElement("afterend", createPanel(module, form));
    setupAutoReadOrdersUI();
  }

  function detectModule() {
    const headingText = normalize(
      Array.from(document.querySelectorAll("h1, h2, h3, .page-title, .box-title, .content-header"))
        .map((el) => el.textContent || "")
        .join(" ")
    );
    const byHeading = MODULES.find((item) => item.names.some((name) => headingText.includes(normalize(name))));
    if (byHeading) return byHeading;

    const pageText = normalize(document.body.innerText || "");
    if (pageText.includes("tracking code") && pageText.includes("order number") && pageText.includes("don vi van chuyen")) {
      return MODULES.find((item) => item.key === "exports");
    }

    const url = normalize(window.location.href);
    if (url.includes("xuat") || url.includes("export")) return MODULES.find((item) => item.key === "exports");
    if (url.includes("don") || url.includes("order")) return MODULES.find((item) => item.key === "orders");

    const activeText = normalize(
      Array.from(document.querySelectorAll(".active, .selected, li.open, a[href]"))
        .filter((el) => el.matches(".active, .selected, li.open") || el.getAttribute("aria-current"))
        .map((el) => el.textContent || "")
        .join(" ")
    );
    return MODULES.find((item) => item.names.some((name) => activeText.includes(normalize(name)))) || null;
  }

  function findFilterForm() {
    const searchInput = Array.from(document.querySelectorAll("input"))
      .find((input) => input.offsetParent !== null && normalize(input.placeholder).includes("tim"));
    if (searchInput) {
      let current = searchInput.parentElement;
      for (let i = 0; current && i < 6; i += 1, current = current.parentElement) {
        const hasDate = Array.from(current.querySelectorAll("input")).some((input) => input.type === "date" || normalize(input.placeholder).includes("ngay"));
        const controls = current.querySelectorAll("input, select, button").length;
        const rect = current.getBoundingClientRect();
        if (hasDate && controls >= 4 && rect.height <= 400) return current;
      }
    }

    const candidates = Array.from(document.querySelectorAll("form, .box, .panel, .row, div"))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        const inputs = el.querySelectorAll("input, select, button").length;
        const formInputs = Array.from(el.querySelectorAll("input"));
        const hasSearch = formInputs.some((input) => normalize(input.placeholder).includes("tim"));
        const hasDate = formInputs.some((input) => input.type === "date" || normalize(input.placeholder).includes("ngay"));
        return inputs >= 4 && hasSearch && hasDate && rect.height <= 400;
      })
      .sort((a, b) => scoreFilterForm(b) - scoreFilterForm(a));

    return candidates[0] || null;
  }

  function enhanceAddOrderButtons() {
    if (!isAddOrderPage()) {
      cleanupAddOrderEnhancements();
      return;
    }

    const platformSelect = findSelectNearLabel(["san", "sàn"]);
    const warehouseSelect = findSelectNearLabel(["kho"]);
    const dateInput = findInputNearLabel(["ngay", "date"]);
    const hourSelect = findSelectNearLabel(["gio", "giờ"]) || Array.from(document.querySelectorAll("select")).find(isHourSelect);

    renderAddFormSelectButtons(platformSelect, {
      key: "platform",
      label: "San",
      options: platformSelect ? getUsefulOptions(platformSelect, { key: "platform" }) : []
    });
    renderAddFormSelectButtons(warehouseSelect, {
      key: "warehouse",
      label: "Kho",
      options: warehouseSelect ? getUsefulOptions(warehouseSelect, { key: "warehouse" }) : []
    });
    renderAddFormDateButtons(dateInput);
    renderAddFormSelectButtons(hourSelect, {
      key: "hour",
      label: "Gio",
      options: hourSelect ? getHourOptions(hourSelect) : []
    });
    renderAddOrderPrograms({
      platformSelect,
      warehouseSelect,
      shopSelect: findSelectNearLabel(["shop"]),
      dateInput,
      hourSelect
    });
  }

  function isAddOrderPage() {
    const heading = normalize(
      Array.from(document.querySelectorAll("h1, h2, h3, .page-title, .box-title, .content-header"))
        .map((el) => el.textContent || "")
        .join(" ")
    );
    const url = normalize(window.location.href);
    const body = normalize(document.body.innerText || "");
    const hasAddFormFields = body.includes("don seeding") && body.includes("hoa don pdf") && body.includes("don hang excel");
    const hasUploadInputs = document.querySelectorAll('input[type="file"]').length >= 2;
    const hasAddRoute = url.includes("order/upload") || url.includes("order/add");
    return hasAddFormFields && hasUploadInputs && (heading.includes("them moi") || hasAddRoute) && !isPrintHistoryPage();
  }

  function cleanupAddOrderEnhancements() {
    const panel = document.getElementById(ADD_PROGRAM_ID);
    if (panel) panel.remove();

    Array.from(document.querySelectorAll(".wqf-add-select-buttons, .wqf-add-date-buttons")).forEach((el) => el.remove());
    Array.from(document.querySelectorAll(".wqf-hidden-add-select")).forEach((select) => {
      select.classList.remove("wqf-hidden-add-select");
      delete select.dataset.wqfAddButtonsReady;
    });
    Array.from(document.querySelectorAll("[data-wqf-add-date-ready]")).forEach((input) => {
      delete input.dataset.wqfAddDateReady;
    });
  }

  function findSelectNearLabel(labelHints) {
    const selects = Array.from(document.querySelectorAll("select"));
    return selects.find((select) => {
      const context = getSelectLabelContext(select);
      return labelHints.some((hint) => context.includes(normalize(hint)));
    }) || null;
  }

  function findInputNearLabel(labelHints) {
    const inputs = Array.from(document.querySelectorAll("input")).filter((input) => !["hidden", "file", "button", "submit"].includes(input.type));
    return inputs.find((input) => {
      const context = getInputLabelContext(input);
      return labelHints.some((hint) => context.includes(normalize(hint)));
    }) || null;
  }

  function getInputLabelContext(input) {
    const parts = [
      input.name,
      input.id,
      input.className,
      input.placeholder,
      input.getAttribute("data-placeholder"),
      input.getAttribute("aria-label")
    ];

    const row = input.closest("tr, .form-group, .row, .control-group");
    if (row) {
      const labels = Array.from(row.querySelectorAll("label, th, td, .control-label"))
        .slice(0, 2)
        .map((el) => el.textContent || "");
      parts.push(labels.join(" "));
    }

    return normalize(parts.join(" "));
  }

  function getSelectLabelContext(select) {
    const parts = [
      select.name,
      select.id,
      select.className,
      select.getAttribute("data-placeholder"),
      select.getAttribute("aria-label")
    ];

    const row = select.closest("tr, .form-group, .row, .control-group");
    if (row) {
      const labels = Array.from(row.querySelectorAll("label, th, td, .control-label"))
        .slice(0, 2)
        .map((el) => el.textContent || "");
      parts.push(labels.join(" "));
    }

    return normalize(parts.join(" "));
  }

  function renderAddFormSelectButtons(select, config) {
    if (!select || !config.options.length) return;

    let holder = select.nextElementSibling && select.nextElementSibling.matches(".wqf-add-select-buttons")
      ? select.nextElementSibling
      : null;

    if (!holder) {
      holder = document.createElement("span");
      holder.className = "wqf-add-select-buttons";
      holder.dataset.key = config.key;
      select.insertAdjacentElement("afterend", holder);
    }

    holder.innerHTML = "";
    config.options.forEach((option) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wqf-add-select-btn";
      btn.textContent = option.text;
      btn.dataset.value = option.value;
      btn.title = option.text;
      btn.addEventListener("click", () => {
        select.value = option.value;
        dispatchChange(select);
        syncAddFormSelectButtons(select, holder);
      });
      holder.appendChild(btn);
    });

    select.classList.add("wqf-hidden-add-select");
    if (select.dataset.wqfAddButtonsReady !== "1") {
      select.addEventListener("change", () => syncAddFormSelectButtons(select, holder));
    }
    select.dataset.wqfAddButtonsReady = "1";
    syncAddFormSelectButtons(select, holder);
  }

  function renderAddFormDateButtons(input) {
    if (!input) return;

    let holder = input.nextElementSibling && input.nextElementSibling.matches(".wqf-add-date-buttons")
      ? input.nextElementSibling
      : null;

    if (!holder) {
      holder = document.createElement("span");
      holder.className = "wqf-add-date-buttons";
      input.insertAdjacentElement("afterend", holder);
    }

    holder.innerHTML = "";
    [
      { label: "Hom nay", days: 0 },
      { label: "Hom qua", days: -1 }
    ].forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wqf-add-select-btn";
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        const date = addDays(startOfDay(new Date()), item.days);
        setInputValue(input, formatDateForInput(input, date));
        syncAddFormDateButtons(input, holder);
      });
      holder.appendChild(btn);
    });

    if (input.dataset.wqfAddDateReady !== "1") {
      input.addEventListener("change", () => syncAddFormDateButtons(input, holder));
      input.addEventListener("input", () => syncAddFormDateButtons(input, holder));
    }
    input.dataset.wqfAddDateReady = "1";
    syncAddFormDateButtons(input, holder);
  }

  function syncAddFormDateButtons(input, holder) {
    const value = parseInputDate(input);
    const today = startOfDay(new Date());
    const yesterday = addDays(today, -1);
    const buttons = Array.from(holder.querySelectorAll(".wqf-add-select-btn"));
    buttons.forEach((btn) => {
      const text = normalize(btn.textContent);
      const active = (text.includes("hom nay") && sameDay(value, today)) || (text.includes("hom qua") && sameDay(value, yesterday));
      btn.classList.toggle("wqf-active", active);
    });
  }

  function syncAddFormSelectButtons(select, holder) {
    Array.from(holder.querySelectorAll(".wqf-add-select-btn")).forEach((btn) => {
      btn.classList.toggle("wqf-active", btn.dataset.value === select.value);
    });
  }

  function renderAddOrderPrograms(controls) {
    const anchor = getAddOrderProgramAnchor(controls);
    if (!anchor) return;

    const oldPanel = document.getElementById(ADD_PROGRAM_ID);
    if (oldPanel) {
      renderAddOrderProgramList(controls);
      return;
    }

    const panel = document.createElement("div");
    panel.id = ADD_PROGRAM_ID;
    panel.innerHTML = `
      <div class="wqf-add-program-head">
        <strong>Chuong trinh them moi</strong>
        <button type="button" class="wqf-btn wqf-save-add">Luu chuong trinh</button>
      </div>
      <div class="wqf-add-program-list"></div>
    `;

    panel.querySelector(".wqf-save-add").addEventListener("click", () => saveAddOrderProgram(controls));
    anchor.insertAdjacentElement("beforebegin", panel);
    renderAddOrderProgramList(controls);
  }

  function getAddOrderProgramAnchor(controls) {
    const first = controls.platformSelect || controls.warehouseSelect || controls.shopSelect || controls.dateInput || controls.hourSelect;
    const row = first && first.closest("tr, .form-group, .row, .control-group");
    return row || first || null;
  }

  function saveAddOrderProgram(controls) {
    const name = window.prompt("Ten chuong trinh them moi:", defaultAddOrderProgramName(controls));
    if (!name) return;

    const programs = readPrograms();
    programs[ADD_ORDER_PROGRAM_KEY] = programs[ADD_ORDER_PROGRAM_KEY] || [];
    programs[ADD_ORDER_PROGRAM_KEY].push({
      id: String(Date.now()),
      name: name.trim(),
      createdAt: new Date().toISOString(),
      pinned: false,
      data: snapshotAddOrderControls(controls)
    });
    writePrograms(programs);
    renderAddOrderProgramList(controls);
  }

  function renderAddOrderProgramList(controls) {
    const panel = document.getElementById(ADD_PROGRAM_ID);
    if (!panel) return;

    const holder = panel.querySelector(".wqf-add-program-list");
    const list = sortPrograms(readPrograms()[ADD_ORDER_PROGRAM_KEY] || []);
    holder.innerHTML = "";

    if (!list.length) {
      holder.hidden = true;
      return;
    }

    holder.hidden = false;
    groupAddOrderPrograms(list).forEach((shopGroup) => {
      const shopBlock = document.createElement("div");
      shopBlock.className = "wqf-add-shop-group";

      const shopTitle = document.createElement("div");
      shopTitle.className = "wqf-add-group-title";
      shopTitle.textContent = shopGroup.shop;
      shopBlock.appendChild(shopTitle);

      shopGroup.hours.forEach((hourGroup) => {
        const hourBlock = document.createElement("div");
        hourBlock.className = "wqf-add-hour-group";

        const hourTitle = document.createElement("span");
        hourTitle.className = "wqf-add-hour-title";
        hourTitle.textContent = hourGroup.hour;
        hourBlock.appendChild(hourTitle);

        hourGroup.programs.forEach((program) => {
          hourBlock.appendChild(createAddOrderProgramItem(program, controls));
        });

        shopBlock.appendChild(hourBlock);
      });

      holder.appendChild(shopBlock);
    });
  }

  function createAddOrderProgramItem(program, controls) {
    const item = document.createElement("span");
    item.className = "wqf-program-item";
    if (program.pinned) item.classList.add("wqf-pinned");

    const applyBtn = button(shortAddOrderProgramName(program), () => applyAddOrderProgram(controls, program));
    applyBtn.classList.add("wqf-program");
    applyBtn.title = program.name;
    item.appendChild(applyBtn);

    const pinBtn = button(program.pinned ? "Bo ghim" : "Ghim", () => toggleAddOrderProgramPin(program.id, controls));
    pinBtn.classList.add("wqf-mini");
    item.appendChild(pinBtn);

    const renameBtn = button("Sua", () => renameAddOrderProgram(program.id, controls));
    renameBtn.classList.add("wqf-mini");
    item.appendChild(renameBtn);

    const removeBtn = button("x", () => removeAddOrderProgram(program.id, controls));
    removeBtn.classList.add("wqf-remove");
    item.appendChild(removeBtn);

    return item;
  }

  function groupAddOrderPrograms(list) {
    const shops = new Map();
    list.forEach((program) => {
      const shop = getProgramControlText(program, "shop") || "Shop khac";
      const hour = getProgramControlText(program, "hour") || "Gio khac";
      if (!shops.has(shop)) shops.set(shop, new Map());
      const hours = shops.get(shop);
      if (!hours.has(hour)) hours.set(hour, []);
      hours.get(hour).push(program);
    });

    return Array.from(shops.entries()).map(([shop, hours]) => ({
      shop,
      hours: Array.from(hours.entries())
        .sort(([a], [b]) => Number(parseHour(a) || 99) - Number(parseHour(b) || 99) || a.localeCompare(b))
        .map(([hour, programs]) => ({ hour, programs }))
    }));
  }

  function getProgramControlText(program, key) {
    const value = program && program.data && program.data[key] && program.data[key].text;
    if (value) return value;
    return parseProgramNamePart(program && program.name, key);
  }

  function parseProgramNamePart(name, key) {
    const parts = String(name || "").split("|").map((part) => part.trim()).filter(Boolean);
    if (key === "shop") return parts[2] || "";
    if (key === "hour") return parts.find((part) => parseHour(part) !== null) || "";
    return "";
  }

  function shortAddOrderProgramName(program) {
    const data = program.data || {};
    return [
      data.platform && data.platform.text,
      data.warehouse && data.warehouse.text,
      data.datePreset ? datePresetLabel(data.datePreset) : data.date && data.date.value
    ].filter(Boolean).join(" | ") || program.name;
  }

  function applyAddOrderProgram(controls, program) {
    restoreAddOrderControls(controls, program.data || {});
  }

  function toggleAddOrderProgramPin(id, controls) {
    const programs = readPrograms();
    const list = programs[ADD_ORDER_PROGRAM_KEY] || [];
    const program = list.find((item) => item.id === id);
    if (!program) return;

    program.pinned = !program.pinned;
    programs[ADD_ORDER_PROGRAM_KEY] = sortPrograms(list).map((item, index) => ({ ...item, order: index }));
    writePrograms(programs);
    renderAddOrderProgramList(controls);
  }

  function renameAddOrderProgram(id, controls) {
    const programs = readPrograms();
    const list = programs[ADD_ORDER_PROGRAM_KEY] || [];
    const program = list.find((item) => item.id === id);
    if (!program) return;

    const name = window.prompt("Ten moi:", program.name);
    if (!name) return;

    program.name = name.trim();
    writePrograms(programs);
    renderAddOrderProgramList(controls);
  }

  function removeAddOrderProgram(id, controls) {
    const programs = readPrograms();
    programs[ADD_ORDER_PROGRAM_KEY] = (programs[ADD_ORDER_PROGRAM_KEY] || []).filter((item) => item.id !== id);
    writePrograms(programs);
    renderAddOrderProgramList(controls);
  }

  function snapshotAddOrderControls(controls) {
    return {
      platform: snapshotControl(controls.platformSelect),
      warehouse: snapshotControl(controls.warehouseSelect),
      shop: snapshotControl(controls.shopSelect),
      hour: snapshotControl(controls.hourSelect),
      date: snapshotControl(controls.dateInput),
      datePreset: detectSingleDatePreset(controls.dateInput)
    };
  }

  function snapshotControl(control) {
    if (!control) return null;
    return {
      selector: selectorFor(control),
      value: control.value,
      text: control.matches && control.matches("select") ? selectedOptionText(control) : control.value
    };
  }

  function restoreAddOrderControls(controls, data) {
    restoreControl(controls.platformSelect, data.platform);
    restoreControl(controls.warehouseSelect, data.warehouse);
    restoreControl(controls.shopSelect, data.shop);
    restoreControl(controls.hourSelect, data.hour);

    if (controls.dateInput && data.date) {
      const dynamicDate = buildSingleDynamicDate(controls.dateInput, data.datePreset);
      setInputValue(controls.dateInput, dynamicDate || data.date.value || "");
      const holder = controls.dateInput.nextElementSibling;
      if (holder && holder.matches(".wqf-add-date-buttons")) syncAddFormDateButtons(controls.dateInput, holder);
    }
  }

  function restoreControl(control, data) {
    if (!control || !data) return;
    control.value = data.value || "";
    dispatchChange(control);
    const holder = control.nextElementSibling;
    if (holder && holder.matches(".wqf-add-select-buttons")) syncAddFormSelectButtons(control, holder);
  }

  function detectSingleDatePreset(input) {
    const date = input ? parseInputDate(input) : null;
    if (!date) return null;

    const today = startOfDay(new Date());
    const yesterday = addDays(today, -1);
    if (sameDay(date, today)) return { type: "today" };
    if (sameDay(date, yesterday)) return { type: "yesterday" };
    return null;
  }

  function buildSingleDynamicDate(input, preset) {
    if (!input || !preset || !preset.type) return "";
    const today = startOfDay(new Date());
    const date = preset.type === "yesterday" ? addDays(today, -1) : today;
    return formatDateForInput(input, date);
  }

  function defaultAddOrderProgramName(controls) {
    return [
      selectedOptionText(controls.platformSelect),
      selectedOptionText(controls.warehouseSelect),
      selectedOptionText(controls.shopSelect),
      controls.dateInput ? datePresetLabel(detectSingleDatePreset(controls.dateInput)) || controls.dateInput.value : "",
      selectedOptionText(controls.hourSelect)
    ].filter(Boolean).join(" | ") || "Chuong trinh them moi";
  }

  function getHourOptions(select) {
    const parsed = Array.from(select.options)
      .map((option, index) => {
        const rawText = (option.textContent || "").trim();
        const rawValue = option.value || "";
        const hour = parseHour(rawText) || parseHour(rawValue) || (/^\d{1,2}$/.test(rawValue) ? String(Number(rawValue)) : null);
        return {
          value: option.value,
          text: hour !== null ? `${hour}H` : rawText,
          hour,
          index
        };
      })
      .filter((option) => option.value && option.text && option.hour !== null)
      .sort((a, b) => Number(a.hour) - Number(b.hour));

    if (parsed.length) return parsed;

    return Array.from(select.options)
      .map((option, index) => ({
        value: option.value,
        text: (option.textContent || "").trim(),
        index
      }))
      .filter((option) => option.value && option.text && !/^--/.test(option.text));
  }

  function enhancePrintHistoryDownloads() {
    if (!isPrintHistoryPage()) return;

    Array.from(document.querySelectorAll("table")).forEach((table) => {
      const fileColumnIndex = findTableColumnIndex(table, "file in");
      if (fileColumnIndex < 0) return;
      addBatchPdfDownloadButton(table);

      Array.from(table.querySelectorAll("tbody tr, tr")).forEach((row) => {
        const cells = Array.from(row.children).filter((cell) => ["TD", "TH"].includes(cell.tagName));
        const cell = cells[fileColumnIndex];
        if (!cell || cell.tagName === "TH" || cell.dataset.wqfPdfReady === "1") return;

        const fileLink = Array.from(cell.querySelectorAll("a")).find((link) => normalize(link.textContent).includes("xem file")) || cell.querySelector("a[href]");
        if (!fileLink) return;

        const href = fileLink.getAttribute("href") || "";
        if (!href || /^javascript:/i.test(href)) {
          const openBtn = document.createElement("button");
          openBtn.type = "button";
          openBtn.className = "wqf-pdf-download";
          openBtn.textContent = "Tai PDF";
          openBtn.title = "Mo file PDF de tai ve";
          openBtn.addEventListener("click", () => fileLink.click());
          cell.appendChild(openBtn);
          cell.dataset.wqfPdfReady = "1";
          return;
        }

        const downloadLink = document.createElement("a");
        downloadLink.className = "wqf-pdf-download";
        downloadLink.textContent = "Tai PDF";
        downloadLink.href = new URL(href, window.location.href).href;
        downloadLink.target = "_blank";
        downloadLink.rel = "noopener";
        downloadLink.download = buildPrintPdfName(row);
        downloadLink.title = "Tai file PDF ve may";
        cell.appendChild(downloadLink);
        cell.dataset.wqfPdfReady = "1";
      });
    });
  }

  function addBatchPdfDownloadButton(table) {
    if (document.querySelector(".wqf-batch-pdf")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "wqf-batch-pdf";
    button.textContent = "Tai tat ca PDF";
    button.title = "Tai lan luot tat ca file PDF dang hien tren bang";
    button.addEventListener("click", () => downloadVisiblePrintPdfs(table, button));

    const speakButton = document.createElement("button");
    speakButton.type = "button";
    speakButton.className = "wqf-speak-count";
    speakButton.textContent = "Đọc số đơn";
    speakButton.title = "Đọc lớn số lượng đơn hàng trên trang";
    speakButton.style.marginLeft = "8px";
    speakButton.addEventListener("click", () => {
      const rows = Array.from(table.querySelectorAll("tbody tr, tr")).filter(row => Array.from(row.children).some(cell => cell.tagName === 'TD'));
      const count = rows.length;
      const msg = new SpeechSynthesisUtterance(`Có ${count} đơn hàng.`);
      msg.lang = 'vi-VN';
      window.speechSynthesis.speak(msg);
    });

    const anchor = table.closest(".box, .panel, .content, div") || table.parentElement;
    if (anchor) {
      anchor.insertAdjacentElement("beforebegin", button);
      button.insertAdjacentElement("afterend", speakButton);
    }
  }

  async function downloadVisiblePrintPdfs(table, button) {
    const links = Array.from(table.querySelectorAll(".wqf-pdf-download"));
    if (!links.length) {
      window.alert("Khong tim thay file PDF de tai.");
      return;
    }

    button.disabled = true;
    const originalText = button.textContent;

    for (let i = 0; i < links.length; i += 1) {
      button.textContent = `Dang tai ${i + 1}/${links.length}`;
      links[i].click();
      await sleep(900);
    }

    button.textContent = originalText;
    button.disabled = false;
  }

  function isPrintHistoryPage() {
    const text = normalize(
      Array.from(document.querySelectorAll("h1, h2, h3, .page-title, .box-title, .content-header"))
        .map((el) => el.textContent || "")
        .join(" ")
    );
    const url = normalize(window.location.href);
    return text.includes("lich su in") || url.includes("lich") || url.includes("print");
  }

  function findTableColumnIndex(table, label) {
    const headerRows = Array.from(table.querySelectorAll("tr")).slice(0, 3);
    for (const row of headerRows) {
      const cells = Array.from(row.children).filter((cell) => ["TD", "TH"].includes(cell.tagName));
      const index = cells.findIndex((cell) => normalize(cell.textContent).includes(label));
      if (index >= 0) return index;
    }
    return -1;
  }

  function buildPrintPdfName(row) {
    const parts = Array.from(row.children)
      .map((cell) => normalize(cell.textContent))
      .filter(Boolean)
      .slice(0, 5)
      .join("-");
    const safe = parts.replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    return `${safe || "wameli-file-in"}.pdf`;
  }

  function scoreFilterForm(el) {
    const rect = el.getBoundingClientRect();
    let score = 0;
    score += el.querySelectorAll("input").length * 4;
    score += el.querySelectorAll("select").length * 3;
    score += el.querySelectorAll("button, input[type='submit'], a").length;
    if (rect.top < 260) score += 20;
    if (rect.height < 150) score += 12;
    if (el.matches("form")) score += 10;
    return score;
  }

  function createPanel(module, form) {
    sortHourSelects(form);

    const panel = document.createElement("div");
    panel.id = APP_ID;
    panel.dataset.module = module.key;
    panel.dataset.anchor = getAnchorSignature(form);
    panel.innerHTML = `
      <button type="button" class="wqf-toggle" title="An/hien khung loc">An</button>
      <div class="wqf-body">
        <div class="wqf-filter-area">
          <div class="wqf-row">
            <strong>Loc nhanh</strong>
            <div class="wqf-group" data-role="ranges"></div>
            <span class="wqf-filter-label">Gio:</span>
            <div class="wqf-group" data-role="hours"></div>
            <button type="button" class="wqf-btn wqf-save">Luu chuong trinh</button>
            <button type="button" class="wqf-btn wqf-clear">Xoa loc</button>
            <span id="wqf-auto-read-container"></span>
          </div>
          <div class="wqf-row wqf-second-row">
            <div class="wqf-selects-inline" data-role="selects"></div>
            <div class="wqf-clip-row">
              <button type="button" class="wqf-btn" id="wqf-action-tich-in" title="Chon Tat ca va In">Tich In</button>
              <input type="text" class="wqf-clip-text" readonly>
              <button type="button" class="wqf-btn wqf-copy-text">Copy text</button>
              <button type="button" class="wqf-btn wqf-copy-shot">Chup anh</button>
              <span class="wqf-clip-status"></span>
            </div>
          </div>
        </div>
        <div class="wqf-programs" data-role="programs"></div>
      </div>
    `;
    applyCollapsedState(panel);

    const ranges = panel.querySelector('[data-role="ranges"]');
    QUICK_RANGES.forEach((range) => {
      ranges.appendChild(button(range.label, () => applyRange(form, range)));
    });

    const hours = panel.querySelector('[data-role="hours"]');
    getQuickHours(form).forEach((hour) => {
      const btn = button(`${hour}H`, () => applyHour(form, hour));
      btn.classList.add("wqf-hour-btn");
      btn.dataset.hour = hour;
      hours.appendChild(btn);
    });

    renderSelectFilters(form, panel);
    syncPanelActiveButtons(form, panel);
    updatePanelForModule(panel, module);
    panel.querySelector(".wqf-toggle").addEventListener("click", () => togglePanel(panel));
    panel.querySelector(".wqf-save").addEventListener("click", () => saveProgram(module.key, form, panel));
    panel.querySelector(".wqf-clear").addEventListener("click", () => clearFilters(form));
    if (module.key !== "exports") setupClipboardTools(form, panel);
    renderPrograms(module.key, form, panel);

    return panel;
  }

  function updatePanelForModule(panel, module) {
    const clipRow = panel.querySelector(".wqf-clip-row");
    if (!clipRow) return;

    const hideClipTools = module && module.key === "exports";
    clipRow.hidden = hideClipTools;
    clipRow.style.display = hideClipTools ? "none" : "inline-flex";
  }

  function applyCollapsedState(panel) {
    const collapsed = localStorage.getItem(COLLAPSED_KEY) === "1";
    panel.classList.toggle("wqf-collapsed", collapsed);
    const toggle = panel.querySelector(".wqf-toggle");
    if (toggle) toggle.textContent = collapsed ? "Hien" : "An";
  }

  function togglePanel(panel) {
    const collapsed = !panel.classList.contains("wqf-collapsed");
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    applyCollapsedState(panel);
  }

  function renderInlineStatusButtons(form) {
    const select = findStatusSelect(form);
    if (!select || select.dataset.wqfStatusReady === "1") {
      if (select) syncStatusButtons(select);
      return;
    }

    const options = getUsefulOptions(select, STATUS_FILTER);
    if (!options.length) return;

    const holder = document.createElement("span");
    holder.className = "wqf-inline-status";
    holder.dataset.wqfStatusButtons = "1";

    const emptyBtn = button("Tat ca", () => {
      select.selectedIndex = 0;
      dispatchChange(select);
      syncStatusButtons(select);
      submitSearch(form);
    });
    emptyBtn.classList.add("wqf-status-btn");
    emptyBtn.dataset.empty = "1";
    holder.appendChild(emptyBtn);

    options.forEach((option) => {
      const btn = button(option.text, () => {
        select.value = option.value;
        dispatchChange(select);
        syncStatusButtons(select);
        submitSearch(form);
      });
      btn.classList.add("wqf-status-btn");
      btn.dataset.value = option.value;
      holder.appendChild(btn);
    });

    select.dataset.wqfStatusReady = "1";
    select.classList.add("wqf-hidden-status-select");

    const autoSearchSelect = document.createElement("select");
    autoSearchSelect.className = "wqf-auto-search";
    autoSearchSelect.innerHTML = `<option value="0">Tat tu tim</option><option value="1">1 phut</option><option value="2">2 phut</option><option value="3">3 phut</option><option value="5">5 phut</option>`;
    autoSearchSelect.value = localStorage.getItem('wqfAutoSearchInterval') || "0";
    autoSearchSelect.addEventListener('change', (e) => {
      localStorage.setItem('wqfAutoSearchInterval', e.target.value);
      location.reload();
    });
    holder.appendChild(autoSearchSelect);

    select.insertAdjacentElement("afterend", holder);
    select.addEventListener("change", () => syncStatusButtons(select));
    syncStatusButtons(select);

    form.style.display = 'flex';
    form.style.flexWrap = 'nowrap';
    form.style.overflowX = 'auto';
    form.style.alignItems = 'center';
    form.style.gap = '5px';
    form.style.paddingBottom = '5px';
  }

  function findStatusSelect(form) {
    const byHint = findSelectByFilter(form, STATUS_FILTER, 0);
    if (byHint) return byHint;

    return Array.from(form.querySelectorAll("select")).find((select) => {
      const options = Array.from(select.options).map((option) => normalize(option.textContent || option.value)).join(" ");
      return options.includes("da in") || options.includes("chua in");
    }) || null;
  }

  function syncStatusButtons(select) {
    const holder = select.nextElementSibling;
    if (!holder || !holder.matches(".wqf-inline-status")) return;

    Array.from(holder.querySelectorAll(".wqf-status-btn")).forEach((btn) => {
      const active = btn.dataset.empty === "1" ? !select.value : btn.dataset.value === select.value;
      btn.classList.toggle("wqf-active", active);
    });
  }

  function renderSelectFilters(form, panel) {
    const holder = panel.querySelector('[data-role="selects"]');
    SELECT_FILTERS.forEach((filter, index) => {
      const select = findSelectByFilter(form, filter, index);
      if (!select) return;

      const options = getUsefulOptions(select, filter);
      if (!options.length) return;

      const group = document.createElement("div");
      group.className = "wqf-select-filter";
      group.dataset.filterKey = filter.key;
      group.dataset.activeValue = select.value || "";

      const label = document.createElement("span");
      label.className = "wqf-filter-label";
      label.textContent = `${filter.label}:`;
      group.appendChild(label);

      options.slice(0, QUICK_SELECT_LIMIT).forEach((option) => {
        const btn = button(shortLabel(option.text), () => applySelectFilter(form, select, option.value));
        btn.classList.add("wqf-choice");
        btn.dataset.value = option.value;
        btn.title = option.text;
        group.appendChild(btn);
      });

      if (options.length > QUICK_SELECT_LIMIT) {
        const picker = document.createElement("select");
        picker.className = "wqf-picker";
        picker.innerHTML = `<option value="">Them...</option>`;
        options.slice(QUICK_SELECT_LIMIT).forEach((option) => {
          const item = document.createElement("option");
          item.value = option.value;
          item.textContent = option.text;
          picker.appendChild(item);
        });
        picker.addEventListener("change", () => {
          if (!picker.value) return;
          applySelectFilter(form, select, picker.value);
          picker.value = "";
        });
        group.appendChild(picker);
      }

      holder.appendChild(group);
      select.addEventListener("change", () => {
        group.dataset.activeValue = select.value || "";
        syncPanelActiveButtons(form, panel);
      });
    });

    holder.hidden = !holder.children.length;
  }

  function syncPanelActiveButtons(form, panel) {
    syncHourButtons(form, panel);
    syncSelectButtons(panel);
  }

  function syncHourButtons(form, panel) {
    const hourSelect = Array.from(form.querySelectorAll("select")).find(isHourSelect);
    const selectedHour = hourSelect ? parseHour(selectedOptionText(hourSelect) || hourSelect.value) : null;
    Array.from(panel.querySelectorAll(".wqf-hour-btn")).forEach((btn) => {
      btn.classList.toggle("wqf-active", selectedHour !== null && btn.dataset.hour === selectedHour);
    });
  }

  function syncSelectButtons(panel) {
    Array.from(panel.querySelectorAll(".wqf-select-filter")).forEach((group) => {
      const activeValue = group.dataset.activeValue || "";
      Array.from(group.querySelectorAll(".wqf-choice")).forEach((btn) => {
        btn.classList.toggle("wqf-active", Boolean(activeValue) && btn.dataset.value === activeValue);
      });
    });
  }

  function syncAllQuickFilterPanels(form) {
    const panel = document.getElementById(APP_ID);
    if (!panel) return;

    Array.from(panel.querySelectorAll(".wqf-select-filter")).forEach((group) => {
      const filter = SELECT_FILTERS.find((item) => item.key === group.dataset.filterKey);
      const select = filter ? findSelectByFilter(form, filter, 0) : null;
      if (select) group.dataset.activeValue = select.value || "";
    });
    syncPanelActiveButtons(form, panel);
    updateClipText(form, panel);
  }

  function setupClipboardTools(form, panel) {
    updateClipText(form, panel);

    const tichInBtn = panel.querySelector("#wqf-action-tich-in");
    if (tichInBtn) {
      tichInBtn.addEventListener('click', doTichIn);
    }

    if (form.dataset.wqfClipReady !== "1") {
      form.addEventListener("change", () => updateClipText(form, panel));
      form.addEventListener("input", () => updateClipText(form, panel));
      form.dataset.wqfClipReady = "1";
    }

    panel.querySelector(".wqf-copy-text").addEventListener("click", () => copyClipText(panel));
    panel.querySelector(".wqf-copy-shot").addEventListener("click", () => copyScreenshotToClipboard(panel));
  }

  function updateClipText(form, panel) {
    const input = panel.querySelector(".wqf-clip-text");
    if (!input) return;

    input.value = buildClipText(form);
  }

  function buildClipText(form) {
    return `FILE ${getSelectedHourText(form)} ${getSelectedDateText(form)} CNMB`.replace(/\s+/g, " ").trim();
  }

  function getSelectedHourText(form) {
    const hourSelect = Array.from(form.querySelectorAll("select")).find(isHourSelect);
    const hour = hourSelect ? parseHour(selectedOptionText(hourSelect) || hourSelect.value) : null;
    return hour !== null ? `${hour}H` : "";
  }

  function getSelectedDateText(form) {
    const dates = findDateInputs(form);
    const sameRange = dates.length >= 2 && dates[0].value && dates[0].value === dates[1].value;
    const date = parseInputDate(sameRange ? dates[0] : dates[1] || dates[0]);
    return date ? toVietnamDate(date) : "";
  }

  async function copyClipText(panel) {
    const input = panel.querySelector(".wqf-clip-text");
    const text = input ? input.value : "";
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setClipStatus(panel, "Da copy text");
    } catch (_) {
      input.select();
      document.execCommand("copy");
      setClipStatus(panel, "Da copy text");
    }
  }

  async function copyScreenshotToClipboard(panel) {
    setClipStatus(panel, "Dang chup toan trang...");

    try {
      const restoreCaptureStyles = prepareFullPageCapture();
      let response;
      try {
        await sleep(120);
        response = await sendRuntimeMessage({ type: "WQF_CAPTURE_FULL_PAGE_AND_COPY" });
      } finally {
        restoreCaptureStyles();
      }
      if (!response || !response.ok) throw new Error(response && response.error || "capture failed");
      setClipStatus(panel, response.mode === "popup" ? "Da mo cua so copy anh" : "Da copy anh");
    } catch (error) {
      setClipStatus(panel, `Loi: ${String(error.message || error).slice(0, 60)}`);
    }
  }

  function prepareFullPageCapture() {
    const changed = [];
    Array.from(document.body.querySelectorAll("*")).forEach((el) => {
      const style = window.getComputedStyle(el);
      if (!["fixed", "sticky"].includes(style.position)) return;

      changed.push({
        el,
        cssText: el.style.cssText
      });

      if (style.position === "fixed") {
        el.style.position = "absolute";
      } else {
        el.style.position = "static";
      }
      el.style.transform = "none";
      el.style.willChange = "auto";
    });

    return () => {
      changed.forEach((item) => {
        item.el.style.cssText = item.cssText;
      });
    };
  }

  async function captureFullPageImage(panel) {
    const originalX = window.scrollX;
    const originalY = window.scrollY;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const pageHeight = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight
    );

    const positions = [];
    for (let y = 0; y < pageHeight; y += viewportHeight) {
      positions.push(Math.min(y, Math.max(0, pageHeight - viewportHeight)));
    }

    const uniquePositions = unique(positions);
    const shots = [];
    try {
      for (let i = 0; i < uniquePositions.length; i += 1) {
        const y = uniquePositions[i];
        setClipStatus(panel, `Dang chup ${i + 1}/${uniquePositions.length}`);
        window.scrollTo(0, y);
        await sleep(260);

        const response = await sendRuntimeMessage({ type: "WQF_CAPTURE_VISIBLE_TAB_ONLY" });
        if (!response || !response.ok || !response.dataUrl) throw new Error(response && response.error || "capture failed");
        shots.push({ y, dataUrl: response.dataUrl });
      }
    } finally {
      window.scrollTo(originalX, originalY);
      await sleep(120);
    }

    return stitchScreenshots(shots, viewportWidth, viewportHeight, pageHeight);
  }

  async function stitchScreenshots(shots, viewportWidth, viewportHeight, pageHeight) {
    if (!shots.length) throw new Error("Khong co anh de ghep");

    const images = [];
    for (const shot of shots) {
      images.push({ y: shot.y, image: await loadImage(shot.dataUrl) });
    }

    const scale = images[0].image.width / viewportWidth;
    const canvas = document.createElement("canvas");
    canvas.width = images[0].image.width;
    canvas.height = Math.ceil(pageHeight * scale);

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    images.forEach(({ y, image }, index) => {
      const destY = Math.round(y * scale);
      const remaining = canvas.height - destY;
      const drawHeight = Math.min(image.height, remaining);
      if (drawHeight <= 0) return;

      ctx.drawImage(
        image,
        0,
        0,
        image.width,
        drawHeight,
        0,
        destY,
        image.width,
        drawHeight
      );
    });

    return canvas.toDataURL("image/png");
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Khong doc duoc anh chup"));
      image.src = dataUrl;
    });
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve) => {
      if (!window.chrome || !chrome.runtime || !chrome.runtime.sendMessage) {
        resolve({ ok: false, error: "runtime unavailable" });
        return;
      }

      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response);
      });
    });
  }

  function setClipStatus(panel, text) {
    const status = panel.querySelector(".wqf-clip-status");
    if (!status) return;

    status.textContent = text;
    clearTimeout(setClipStatus.timer);
    setClipStatus.timer = setTimeout(() => {
      status.textContent = "";
    }, 2200);
  }

  function findSelectByFilter(form, filter, fallbackIndex) {
    const selects = Array.from(form.querySelectorAll("select"));
    const byHint = selects.find((select) => {
      const text = normalize([
        select.name,
        select.id,
        select.className,
        select.getAttribute("data-placeholder"),
        select.getAttribute("aria-label"),
        select.innerText
      ].join(" "));
      return filter.hints.some((hint) => text.includes(normalize(hint)));
    });

    if (byHint) return byHint;
    if (filter.key === "status") return null;

    const nonHourSelects = selects.filter((select) => !isHourSelect(select));
    return nonHourSelects[fallbackIndex] || null;
  }

  function isHourSelect(select) {
    const hint = normalize([
      select.name,
      select.id,
      select.className,
      select.getAttribute("data-placeholder"),
      select.getAttribute("aria-label"),
      select.getAttribute("title"),
      select.innerText,
      nearbyLabelText(select)
    ].join(" "));
    if (hint.includes("gio") || hint.includes("hour")) return true;

    const hourOptions = Array.from(select.options).filter((option) => {
      const rawText = (option.textContent || "").trim();
      const rawValue = (option.value || "").trim();
      return parseHour(rawText) !== null || parseHour(rawValue) !== null;
    });
    return hourOptions.length >= 3 && hourOptions.every((option) => {
      const label = normalize(option.textContent || option.value || "");
      return /^\d{1,2}h?$/.test(label) || label.includes("gio");
    });
  }

  function nearbyLabelText(el) {
    const parts = [];
    const label = el.closest ? el.closest("label") : null;
    if (label) parts.push(label.textContent || "");

    let sibling = el.previousElementSibling;
    for (let i = 0; sibling && i < 2; i += 1, sibling = sibling.previousElementSibling) {
      parts.push(sibling.textContent || sibling.value || "");
    }

    const parentText = el.parentElement ? (el.parentElement.textContent || "").trim() : "";
    if (parentText.length <= 80) parts.push(parentText);
    return parts.join(" ");
  }

  function getQuickHours(form) {
    const hourSelect = Array.from(form.querySelectorAll("select")).find(isHourSelect);
    if (!hourSelect) return QUICK_HOURS;

    const hours = Array.from(hourSelect.options)
      .map((option) => parseHour(option.textContent || option.value))
      .filter((hour) => hour !== null);

    return unique(hours).sort((a, b) => Number(a) - Number(b));
  }

  function sortHourSelects(form) {
    Array.from(form.querySelectorAll("select")).filter(isHourSelect).forEach((select) => {
      const options = Array.from(select.options);
      const selectedValue = select.value;
      const placeholders = options.filter((option) => parseHour(option.textContent || option.value) === null);
      const hourOptions = options
        .filter((option) => parseHour(option.textContent || option.value) !== null)
        .sort((a, b) => Number(parseHour(a.textContent || a.value)) - Number(parseHour(b.textContent || b.value)));

      [...placeholders, ...hourOptions].forEach((option) => select.appendChild(option));
      select.value = selectedValue;
    });
  }

  function parseHour(value) {
    const match = String(value || "").match(/\b(\d{1,2})\s*h?\b/i);
    if (!match) return null;
    const hour = Number(match[1]);
    return hour >= 0 && hour <= 23 ? String(hour) : null;
  }

  function unique(values) {
    return Array.from(new Set(values));
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getUsefulOptions(select, filter) {
    const options = Array.from(select.options)
      .map((option) => ({
        value: option.value,
        text: (option.textContent || "").trim()
      }))
      .filter((option) => option.value && option.text && !/^--/.test(option.text));

    return sortSelectOptions(options, filter);
  }

  function sortSelectOptions(options, filter) {
    const order = SELECT_OPTION_ORDER[filter.key];
    if (!order) return options;

    return options.slice().sort((a, b) => {
      const aIndex = orderedOptionIndex(a.text, order);
      const bIndex = orderedOptionIndex(b.text, order);
      if (aIndex !== bIndex) return aIndex - bIndex;
      return normalize(a.text).localeCompare(normalize(b.text));
    });
  }

  function orderedOptionIndex(text, order) {
    const normalized = normalize(text);
    const index = order.findIndex((item) => normalized === item || normalized.includes(item));
    return index >= 0 ? index : order.length + 100;
  }

  function applySelectFilter(form, select, value) {
    select.value = value;
    dispatchChange(select);
    syncAllQuickFilterPanels(form);
    submitSearch(form);
  }

  function shortLabel(value) {
    const text = String(value || "").trim();
    return text.length > 16 ? `${text.slice(0, 15)}...` : text;
  }

  function button(label, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wqf-btn";
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  }

  function applyRange(form, range) {
    const dates = findDateInputs(form);
    if (dates.length < 2) return;

    const today = startOfDay(new Date());
    let from = new Date(today);
    let to = new Date(today);

    if (range.month) {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      from.setDate(today.getDate() + range.days);
      if (range.days === -1) to = new Date(from);
    }

    setInputValue(dates[0], formatDateForInput(dates[0], from));
    setInputValue(dates[1], formatDateForInput(dates[1], to));
    submitSearch(form);
  }

  function applyHour(form, hour) {
    const hourSelect = Array.from(form.querySelectorAll("select")).find(isHourSelect);

    if (!hourSelect) return;

    const option = Array.from(hourSelect.options).find((item) => {
      const value = normalize(item.value || "");
      const label = normalize(item.textContent || "");
      return value === hour || label === hour || label.includes(`${hour}h`) || label.includes(`${hour} gio`);
    });

    if (option) {
      hourSelect.value = option.value;
      dispatchChange(hourSelect);
      syncAllQuickFilterPanels(form);
      submitSearch(form);
    }
  }

  function clearFilters(form) {
    Array.from(form.querySelectorAll("input")).forEach((input) => {
      if (["hidden", "button", "submit"].includes(input.type)) return;
      setInputValue(input, "");
    });
    Array.from(form.querySelectorAll("select")).forEach((select) => {
      select.selectedIndex = 0;
      dispatchChange(select);
    });
    submitSearch(form);
  }

  function saveProgram(moduleKey, form, panel) {
    const name = window.prompt("Ten chuong trinh loc:", defaultProgramName(form));
    if (!name) return;

    const programs = readPrograms();
    programs[moduleKey] = programs[moduleKey] || [];
    programs[moduleKey].push({
      id: String(Date.now()),
      name: name.trim(),
      createdAt: new Date().toISOString(),
      pinned: false,
      data: snapshotForm(form)
    });
    writePrograms(programs);
    renderPrograms(moduleKey, form, panel);
  }

  function protectProgramControl(control, item, options = {}) {
    const originalDraggable = item.draggable;
    const disableDrag = () => { item.draggable = false; };
    const enableDrag = () => { item.draggable = originalDraggable; };
    const stopBubble = (event) => event.stopPropagation();

    ["pointerdown", "mousedown", "touchstart", "focus", "mouseenter"].forEach((eventName) => {
      control.addEventListener(eventName, (event) => {
        stopBubble(event);
        disableDrag();
      });
    });
    ["pointerup", "touchend", "mouseleave", "blur"].forEach((eventName) => {
      control.addEventListener(eventName, enableDrag);
    });
    control.addEventListener("dragstart", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    control.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!options.showPicker || typeof control.showPicker !== "function") return;

      try {
        control.focus({ preventScroll: true });
        control.showPicker();
      } catch (error) {
        // Some browsers only allow the native picker in very specific user gestures.
      }
    });
  }

  function renderPrograms(moduleKey, form, panel) {
    const holder = panel.querySelector('[data-role="programs"]');
    const list = sortPrograms(readPrograms()[moduleKey] || []);
    holder.innerHTML = "";

    if (!list.length) {
      holder.hidden = true;
      return;
    }

    holder.hidden = false;
    const header = document.createElement("div");
    header.className = "wqf-program-header";

    const title = document.createElement("span");
    title.className = "wqf-muted";
    title.textContent = "Chuong trinh da luu:";
    header.appendChild(title);

    const controls = document.createElement("span");
    controls.className = "wqf-program-group-controls";
    const groupMode = getProgramGroupMode(moduleKey);
    [
      { mode: "hour", label: "Nhom gio" },
      { mode: "platform", label: "Nhom san" },
      { mode: "none", label: "Bo nhom" }
    ].forEach((item) => {
      const btn = button(item.label, () => {
        setProgramGroupMode(moduleKey, item.mode);
        renderPrograms(moduleKey, form, panel);
      });
      btn.classList.add("wqf-mini");
      if (groupMode === item.mode) btn.classList.add("wqf-active");
      controls.appendChild(btn);
    });
    header.appendChild(controls);
    holder.appendChild(header);

    if (groupMode !== "none") {
      renderGroupedPrograms(holder, list, groupMode, moduleKey, form, panel);
      return;
    }

    list.forEach((program) => {
      const item = document.createElement("span");
      item.className = "wqf-program-item";
      item.draggable = true;
      item.dataset.id = program.id;
      if (program.pinned) item.classList.add("wqf-pinned");

      const applyBtn = button(program.name, () => {
        restoreForm(form, program.data, program);
        submitSearch(form);
      });
      applyBtn.classList.add("wqf-program");
      applyBtn.title = `Goi lai chuong trinh loc: ${program.name}`;
      item.appendChild(applyBtn);

      const enableCheck = document.createElement("input");
      enableCheck.type = "checkbox";
      enableCheck.className = "wqf-prog-enable";
      enableCheck.title = "Bat/Tat hen gio";
      enableCheck.checked = localStorage.getItem(`wqfProgEnable_${program.id}`) === "1";
      enableCheck.addEventListener("change", (e) => {
        localStorage.setItem(`wqfProgEnable_${program.id}`, e.target.checked ? "1" : "0");
      });
      protectProgramControl(enableCheck, item);
      item.appendChild(enableCheck);

      const timeInput = document.createElement("input");
      timeInput.type = "time";
      timeInput.className = "wqf-prog-time";
      timeInput.title = "Hen gio chay";
      timeInput.value = localStorage.getItem(`wqfProgTime_${program.id}`) || "";
      timeInput.addEventListener("change", (e) => {
        if (e.target.value) {
          localStorage.setItem(`wqfProgTime_${program.id}`, e.target.value);
        } else {
          localStorage.removeItem(`wqfProgTime_${program.id}`);
        }
      });
      protectProgramControl(timeInput, item, { showPicker: true });
      item.appendChild(timeInput);
      
      const runNowBtn = document.createElement("button");
      runNowBtn.textContent = "▶";
      runNowBtn.className = "wqf-mini wqf-run-now";
      runNowBtn.title = "Chay luon";
      runNowBtn.addEventListener("click", (e) => {
         e.preventDefault();
         e.stopPropagation();
         sessionStorage.setItem('wqfPendingTichIn', '1');
         applyBtn.click();
      });
      protectProgramControl(runNowBtn, item);
      item.appendChild(runNowBtn);

      const removeBtn = button("x", () => removeProgram(moduleKey, program.id, form, panel));
      removeBtn.classList.add("wqf-remove");
      removeBtn.title = `Xoa ${program.name}`;
      item.appendChild(removeBtn);

      item.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData("text/plain", program.id);
        event.dataTransfer.effectAllowed = "move";
        item.classList.add("wqf-dragging");
      });
      item.addEventListener("dragend", () => item.classList.remove("wqf-dragging"));
      item.addEventListener("dragover", (event) => {
        event.preventDefault();
        item.classList.add("wqf-dragover");
      });
      item.addEventListener("dragleave", () => item.classList.remove("wqf-dragover"));
      item.addEventListener("drop", (event) => {
        event.preventDefault();
        item.classList.remove("wqf-dragover");
        moveProgram(moduleKey, event.dataTransfer.getData("text/plain"), program.id, form, panel);
      });

      holder.appendChild(item);
    });
  }

  function renderGroupedPrograms(holder, list, groupMode, moduleKey, form, panel) {
    groupPrograms(list, groupMode).forEach((group) => {
      const block = document.createElement("div");
      block.className = "wqf-program-group-block";

      const label = document.createElement("div");
      label.className = "wqf-program-group-title";
      label.textContent = group.label;
      block.appendChild(label);

      const items = document.createElement("div");
      items.className = "wqf-program-group-items";
      group.programs.forEach((program) => {
        const item = document.createElement("span");
        item.className = "wqf-program-item";
        item.dataset.id = program.id;
        if (program.pinned) item.classList.add("wqf-pinned");

        const applyBtn = button(shortProgramName(program, groupMode), () => {
          restoreForm(form, program.data, program);
          submitSearch(form);
        });
        applyBtn.classList.add("wqf-program");
        applyBtn.title = program.name;
        item.appendChild(applyBtn);

        const enableCheck = document.createElement("input");
        enableCheck.type = "checkbox";
        enableCheck.className = "wqf-prog-enable";
        enableCheck.title = "Bat/Tat hen gio";
        enableCheck.checked = localStorage.getItem(`wqfProgEnable_${program.id}`) === "1";
        enableCheck.addEventListener("change", (e) => {
          localStorage.setItem(`wqfProgEnable_${program.id}`, e.target.checked ? "1" : "0");
        });
        protectProgramControl(enableCheck, item);
        item.appendChild(enableCheck);

        const timeInput = document.createElement("input");
        timeInput.type = "time";
        timeInput.className = "wqf-prog-time";
        timeInput.title = "Hen gio chay";
        timeInput.value = localStorage.getItem(`wqfProgTime_${program.id}`) || "";
        timeInput.addEventListener("change", (e) => {
          if (e.target.value) {
            localStorage.setItem(`wqfProgTime_${program.id}`, e.target.value);
          } else {
            localStorage.removeItem(`wqfProgTime_${program.id}`);
          }
        });
        protectProgramControl(timeInput, item, { showPicker: true });
        item.appendChild(timeInput);
        
        const runNowBtn = document.createElement("button");
        runNowBtn.textContent = "▶";
        runNowBtn.className = "wqf-mini wqf-run-now";
        runNowBtn.title = "Chay luon";
        runNowBtn.addEventListener("click", (e) => {
           e.preventDefault();
           e.stopPropagation();
           sessionStorage.setItem('wqfPendingTichIn', '1');
           applyBtn.click();
        });
        protectProgramControl(runNowBtn, item);
        item.appendChild(runNowBtn);

        const removeBtn = button("x", () => removeProgram(moduleKey, program.id, form, panel));
        removeBtn.classList.add("wqf-remove");
        removeBtn.title = `Xoa ${program.name}`;
        item.appendChild(removeBtn);

        items.appendChild(item);
      });

      block.appendChild(items);
      holder.appendChild(block);
    });
  }

  function groupPrograms(list, mode) {
    const groups = new Map();
    list.forEach((program) => {
      const label = getProgramGroupLabel(program, mode);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(program);
    });

    return Array.from(groups.entries())
      .sort(([a], [b]) => compareGroupLabels(a, b, mode))
      .map(([label, programs]) => ({ label, programs }));
  }

  function getProgramGroupLabel(program, mode) {
    if (mode === "hour") return parseProgramHour(program) || "Khac";
    if (mode === "platform") return parseProgramPlatform(program) || "Khac";
    return "Tat ca";
  }

  function compareGroupLabels(a, b, mode) {
    if (mode === "hour") return Number(parseHour(a) || 99) - Number(parseHour(b) || 99) || a.localeCompare(b);
    if (mode === "platform") {
      const order = SELECT_OPTION_ORDER.platform || [];
      const aIndex = orderedOptionIndex(a, order);
      const bIndex = orderedOptionIndex(b, order);
      if (aIndex !== bIndex) return aIndex - bIndex;
    }
    return a.localeCompare(b);
  }

  function parseProgramHour(program) {
    const fromData = getProgramSelectTextByIndex(program, 0);
    const fromDataHour = parseHour(fromData);
    if (fromDataHour !== null) return `${fromDataHour}H`;

    const fromName = String(program.name || "").split("|").find((part) => parseHour(part) !== null);
    const hour = parseHour(fromName);
    return hour !== null ? `${hour}H` : "";
  }

  function parseProgramPlatform(program) {
    const parts = String(program.name || "").split("|").map((part) => part.trim());
    const fromName = parts.find((part) => {
      const normalized = normalize(part);
      return ["shopee", "ticktok", "tiktok", "best", "don ngoai", "viettel", "lazada", "tiki"].some((key) => normalized.includes(key));
    });
    return fromName || getProgramSelectTextByIndex(program, 2) || "";
  }

  function getProgramSelectTextByIndex(program, index) {
    const item = program && program.data && program.data.selects && program.data.selects[index];
    return item && item.text || "";
  }

  function shortProgramName(program, groupMode) {
    const parts = String(program.name || "").split("|").map((part) => part.trim()).filter(Boolean);
    if (groupMode === "hour") {
      return parts.filter((part) => parseHour(part) === null).join(" | ") || program.name;
    }
    if (groupMode === "platform") {
      const platform = parseProgramPlatform(program);
      return parts.filter((part) => part !== platform).join(" | ") || program.name;
    }
    return program.name;
  }

  function getProgramGroupMode(moduleKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(PROGRAM_GROUP_KEY) || "{}");
      return saved[moduleKey] || "none";
    } catch (_) {
      return "none";
    }
  }

  function setProgramGroupMode(moduleKey, mode) {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(PROGRAM_GROUP_KEY) || "{}");
    } catch (_) {
      saved = {};
    }
    saved[moduleKey] = mode;
    localStorage.setItem(PROGRAM_GROUP_KEY, JSON.stringify(saved));
  }

  function sortPrograms(programs) {
    return programs
      .map((program, index) => ({ ...program, order: typeof program.order === "number" ? program.order : index }))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || a.order - b.order);
  }

  function saveProgramList(moduleKey, programs) {
    const allPrograms = readPrograms();
    allPrograms[moduleKey] = programs.map((program, index) => ({ ...program, order: index }));
    writePrograms(allPrograms);
  }

  function renameProgram(moduleKey, id, form, panel) {
    const programs = readPrograms();
    const list = programs[moduleKey] || [];
    const program = list.find((item) => item.id === id);
    if (!program) return;

    const name = window.prompt("Ten moi:", program.name);
    if (!name) return;

    program.name = name.trim();
    writePrograms(programs);
    renderPrograms(moduleKey, form, panel);
  }

  function toggleProgramPin(moduleKey, id, form, panel) {
    const programs = readPrograms();
    const list = programs[moduleKey] || [];
    const program = list.find((item) => item.id === id);
    if (!program) return;

    program.pinned = !program.pinned;
    saveProgramList(moduleKey, sortPrograms(list));
    renderPrograms(moduleKey, form, panel);
  }

  function moveProgram(moduleKey, sourceId, targetId, form, panel) {
    if (!sourceId || !targetId || sourceId === targetId) return;

    const list = sortPrograms(readPrograms()[moduleKey] || []);
    const sourceIndex = list.findIndex((item) => item.id === sourceId);
    const targetIndex = list.findIndex((item) => item.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const [source] = list.splice(sourceIndex, 1);
    list.splice(targetIndex, 0, source);
    saveProgramList(moduleKey, list);
    renderPrograms(moduleKey, form, panel);
  }

  function removeProgram(moduleKey, id, form, panel) {
    const programs = readPrograms();
    programs[moduleKey] = (programs[moduleKey] || []).filter((item) => item.id !== id);
    writePrograms(programs);
    renderPrograms(moduleKey, form, panel);
  }

  function exportProgramsJson() {
    const payload = {
      app: "Wameli Quick Filter",
      version: 1,
      exportedAt: new Date().toISOString(),
      programs: readPrograms()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wameli-quick-filter-${toIsoDate(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function importProgramsJson(event, moduleKey, form, panel) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const imported = normalizeImportedPrograms(parsed);
        if (!imported) {
          window.alert("File JSON khong dung dinh dang chuong trinh loc.");
          return;
        }

        const current = readPrograms();
        const merged = mergePrograms(current, imported);
        writePrograms(merged);
        renderPrograms(moduleKey, form, panel);
        window.alert("Da nhap chuong trinh loc tu file JSON.");
      } catch (_) {
        window.alert("Khong doc duoc file JSON.");
      }
    };
    reader.readAsText(file);
  }

  function normalizeImportedPrograms(parsed) {
    const programs = parsed && parsed.programs ? parsed.programs : parsed;
    if (!programs || typeof programs !== "object" || Array.isArray(programs)) return null;

    const normalized = {};
    Object.keys(programs).forEach((moduleKey) => {
      if (!Array.isArray(programs[moduleKey])) return;
      normalized[moduleKey] = programs[moduleKey]
        .filter((program) => program && typeof program === "object" && program.name && program.data)
        .map((program, index) => ({
          ...program,
          id: program.id ? String(program.id) : `${Date.now()}-${moduleKey}-${index}`,
          name: String(program.name),
          createdAt: program.createdAt || new Date().toISOString(),
          pinned: Boolean(program.pinned),
          order: typeof program.order === "number" ? program.order : index
        }));
    });

    return Object.keys(normalized).length ? normalized : null;
  }

  function mergePrograms(current, imported) {
    const merged = { ...current };
    Object.keys(imported).forEach((moduleKey) => {
      const existing = merged[moduleKey] || [];
      const existingKeys = new Set(existing.map(programKey));
      const incoming = imported[moduleKey].filter((program) => !existingKeys.has(programKey(program)));
      merged[moduleKey] = existing.concat(incoming).map((program, index) => ({ ...program, order: index }));
    });
    return merged;
  }

  function programKey(program) {
    return `${normalize(program.name)}::${JSON.stringify(program.data || {})}`;
  }

  function snapshotForm(form) {
    const inputs = Array.from(form.querySelectorAll("input"));
    const selects = Array.from(form.querySelectorAll("select"));
    return {
      datePreset: detectDatePreset(form),
      inputs: inputs.map((input, index) => ({
        index,
        selector: selectorFor(input),
        value: input.value
      })),
      selects: selects.map((select, index) => ({
        index,
        selector: selectorFor(select),
        value: select.value,
        text: selectedOptionText(select),
        role: isHourSelect(select) ? "hour" : ""
      }))
    };
  }

  function restoreForm(form, data, program) {
    const inputs = Array.from(form.querySelectorAll("input"));
    const selects = Array.from(form.querySelectorAll("select"));
    const dynamicDates = buildDynamicDates(form, data.datePreset || inferLegacyDatePreset(data, program));

    (data.inputs || []).forEach((item) => {
      const input = findBySelector(form, item.selector) || inputs[item.index];
      if (!input) return;

      const dynamicValue = dynamicDates[item.index];
      setInputValue(input, dynamicValue || item.value || "");
    });
    (data.selects || []).forEach((item) => {
      const select = findBySelector(form, item.selector) || selects[item.index];
      if (select) {
        select.value = item.value || "";
        dispatchChange(select);
      }
    });

    restoreStoredHourSelect(form, data);
  }

  function restoreStoredHourSelect(form, data) {
    const hourSelect = Array.from(form.querySelectorAll("select")).find(isHourSelect);
    const storedHour = findStoredHourSelect(data);
    if (!hourSelect || !storedHour) return;

    const hour = parseHour(storedHour.text) || parseHour(storedHour.value);
    const option = Array.from(hourSelect.options).find((item) => {
      return item.value === storedHour.value || parseHour(item.textContent) === hour || parseHour(item.value) === hour;
    });
    if (!option) return;

    hourSelect.value = option.value;
    dispatchChange(hourSelect);
  }

  function findStoredHourSelect(data) {
    const selects = data && Array.isArray(data.selects) ? data.selects : [];
    return selects.find((item) => item.role === "hour") || selects.find((item) => isStoredHourOptionText(item.text));
  }

  function isStoredHourOptionText(value) {
    const text = normalize(value || "");
    return /^\d{1,2}h?$/.test(text) || text.includes("gio");
  }

  function detectDatePreset(form) {
    const dates = findDateInputs(form);
    if (dates.length < 2) return null;

    const from = parseInputDate(dates[0]);
    const to = parseInputDate(dates[1]);
    if (!from || !to) return null;

    const today = startOfDay(new Date());
    const yesterday = addDays(today, -1);
    const sevenDaysAgo = addDays(today, -6);
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    if (sameDay(from, today) && sameDay(to, today)) return { type: "today" };
    if (sameDay(from, yesterday) && sameDay(to, yesterday)) return { type: "yesterday" };
    if (sameDay(from, sevenDaysAgo) && sameDay(to, today)) return { type: "last7days" };
    if (sameDay(from, firstDayOfMonth) && sameDay(to, today)) return { type: "thisMonth" };

    return null;
  }

  function buildDynamicDates(form, preset) {
    const values = {};
    if (!preset || !preset.type) return values;

    const dates = findDateInputs(form);
    if (dates.length < 2) return values;

    const today = startOfDay(new Date());
    let from = new Date(today);
    let to = new Date(today);

    if (preset.type === "yesterday") {
      from = addDays(today, -1);
      to = addDays(today, -1);
    } else if (preset.type === "last7days") {
      from = addDays(today, -6);
    } else if (preset.type === "thisMonth") {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
    }

    const inputs = Array.from(form.querySelectorAll("input"));
    const fromIndex = inputs.indexOf(dates[0]);
    const toIndex = inputs.indexOf(dates[1]);
    if (fromIndex >= 0) values[fromIndex] = formatDateForInput(dates[0], from);
    if (toIndex >= 0) values[toIndex] = formatDateForInput(dates[1], to);
    return values;
  }

  function inferLegacyDatePreset(data, program) {
    if (!program || !program.createdAt || data.datePreset) return null;

    const savedDate = startOfDay(new Date(program.createdAt));
    if (Number.isNaN(savedDate.getTime())) return null;

    const values = (data.inputs || [])
      .map((item) => parseStoredDate(item.value))
      .filter(Boolean);
    if (values.length < 2) return null;

    const from = values[0];
    const to = values[1];
    const yesterday = addDays(savedDate, -1);
    const sevenDaysAgo = addDays(savedDate, -6);
    const firstDayOfMonth = new Date(savedDate.getFullYear(), savedDate.getMonth(), 1);

    if (sameDay(from, savedDate) && sameDay(to, savedDate)) return { type: "today" };
    if (sameDay(from, yesterday) && sameDay(to, yesterday)) return { type: "yesterday" };
    if (sameDay(from, sevenDaysAgo) && sameDay(to, savedDate)) return { type: "last7days" };
    if (sameDay(from, firstDayOfMonth) && sameDay(to, savedDate)) return { type: "thisMonth" };

    return null;
  }

  function findDateInputs(form) {
    const inputs = Array.from(form.querySelectorAll("input")).filter((input) => {
      const hint = normalize([input.placeholder, input.name, input.id, input.className].join(" "));
      return input.type === "date" || hint.includes("ngay") || hint.includes("date");
    });
    return inputs.slice(0, 2);
  }

  function submitSearch(form) {
    const searchControl = Array.from(form.querySelectorAll("button, input[type='submit'], a")).find((el) => {
      const text = normalize(el.textContent || el.value || el.title || "");
      return text.includes("tim kiem") || text === "search";
    });

    if (searchControl) {
      searchControl.click();
    } else if (form.matches("form")) {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    }
  }

  function setInputValue(input, value) {
    input.value = value;
    dispatchChange(input);
  }

  function dispatchChange(el) {
    const inlineOnChange = el.getAttribute("onchange");
    if (inlineOnChange) el.removeAttribute("onchange");

    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));

    if (window.jQuery) {
      try {
        window.jQuery(el).trigger("change");
      } catch (err) {}
    }

    if (inlineOnChange) el.setAttribute("onchange", inlineOnChange);
  }

  function formatDateForInput(input, date) {
    if (input.type === "date") return toIsoDate(date);
    const current = input.value || "";
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(current)) return toVietnamDate(date);
    if (/^\d{2}-\d{2}-\d{4}$/.test(current)) return toVietnamDate(date).replaceAll("/", "-");
    return toIsoDate(date);
  }

  function toIsoDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function toVietnamDate(date) {
    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    return `${d}/${m}/${date.getFullYear()}`;
  }

  function parseInputDate(input) {
    return parseStoredDate(input.value);
  }

  function parseStoredDate(value) {
    value = (value || "").trim();
    if (!value) return null;

    let match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

    match = value.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/);
    if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : startOfDay(date);
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  function sameDay(a, b) {
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function selectorFor(el) {
    if (el.id) return `#${cssEscape(el.id)}`;
    if (el.name) return `${el.tagName.toLowerCase()}[name="${cssEscape(el.name)}"]`;
    const siblings = Array.from(el.parentElement ? el.parentElement.querySelectorAll(el.tagName) : []);
    return `${el.tagName.toLowerCase()}:nth-of-type(${siblings.indexOf(el) + 1})`;
  }

  function findBySelector(root, selector) {
    try {
      return root.querySelector(selector);
    } catch (_) {
      return null;
    }
  }

  function cssEscape(value) {
    if (window.CSS && window.CSS.escape) return window.CSS.escape(value);
    return String(value).replace(/["\\#.:,[\]>+~*]/g, "\\$&");
  }

  function getAnchorSignature(form) {
    return `${form.tagName}:${form.querySelectorAll("input").length}:${form.querySelectorAll("select").length}`;
  }

  function defaultProgramName(form) {
    const dates = findDateInputs(form).map((input) => input.value).filter(Boolean);
    const hour = Array.from(form.querySelectorAll("select")).find(isHourSelect);
    const datePreset = detectDatePreset(form);
    const selectedLabels = Array.from(form.querySelectorAll("select"))
      .filter((select) => select.value && select !== hour)
      .map((select) => {
        const option = Array.from(select.options).find((item) => item.value === select.value);
        return option ? option.textContent.trim() : select.value;
      })
      .filter(Boolean)
      .slice(0, 3);
    return [datePresetLabel(datePreset) || dates.join(" - "), selectedOptionText(hour), selectedLabels.join(" / ")]
      .filter(Boolean)
      .join(" | ") || "Chuong trinh moi";
  }

  function selectedOptionText(select) {
    if (!select || !select.value) return "";
    const option = Array.from(select.options).find((item) => item.value === select.value);
    return option ? option.textContent.trim() : select.value;
  }

  function datePresetLabel(preset) {
    if (!preset) return "";
    if (preset.type === "today") return "Hom nay";
    if (preset.type === "yesterday") return "Hom qua";
    if (preset.type === "last7days") return "7 ngay";
    if (preset.type === "thisMonth") return "Thang nay";
    return "";
  }

  function setupAutoReadOrdersUI() {
    const url = window.location.href || "";
    if (!url.includes("order/upload") && !url.includes("order/add")) return;
    
    if (document.getElementById('wqf-auto-read-panel')) return;

    const panel = document.createElement('span');
    panel.id = 'wqf-auto-read-panel';
    panel.style.marginLeft = '15px';
    panel.style.display = 'inline-flex';
    panel.style.alignItems = 'center';
    panel.style.gap = '5px';

    const readBtn = document.createElement('button');
    readBtn.type = 'button';
    readBtn.textContent = 'Đọc';
    readBtn.style.padding = '2px 8px';
    readBtn.style.height = '26px';
    readBtn.style.cursor = 'pointer';
    readBtn.style.background = '#fff';
    readBtn.style.border = '1px solid #ccc';
    readBtn.style.borderRadius = '3px';
    readBtn.title = 'Phát âm thanh đọc số đơn hàng hiện có';

    readBtn.addEventListener('click', () => {
      const pdfs = document.querySelectorAll('a[href$=".pdf"]').length;
      const msg = new SpeechSynthesisUtterance(`Có ${pdfs} đơn hàng.`);
      msg.lang = 'vi-VN';
      window.speechSynthesis.speak(msg);
    });

    const autoReadSelect = document.createElement('select');
    autoReadSelect.className = 'wqf-auto-read';
    autoReadSelect.style.height = '26px';
    autoReadSelect.innerHTML = `<option value="0">Tắt đọc</option><option value="1">Đọc 1p</option><option value="2">Đọc 2p</option><option value="3">Đọc 3p</option><option value="5">Đọc 5p</option>`;
    autoReadSelect.value = localStorage.getItem('wqf_auto_read_interval') || "0";

    autoReadSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      localStorage.setItem('wqf_auto_read_interval', val);
      if (val === "0") {
        localStorage.setItem('wqf_auto_read_active', 'false');
      } else {
        localStorage.setItem('wqf_auto_read_active', 'true');
        localStorage.setItem('wqf_auto_read_next_time', Date.now() + (parseInt(val) * 60000));
      }
    });

    panel.appendChild(readBtn);
    panel.appendChild(autoReadSelect);

    const targetContainer = document.getElementById('wqf-auto-read-container');
    if (targetContainer) {
      targetContainer.appendChild(panel);
    } else {
      const autoSearch = document.querySelector('.wqf-auto-search');
      if (autoSearch) {
        autoSearch.insertAdjacentElement('afterend', panel);
      } else {
        const wrapper = document.querySelector('.wrap_list_pr') || document.querySelector('.table-responsive') || document.querySelector('table');
        if (wrapper) wrapper.insertAdjacentElement('beforebegin', panel);
      }
    }
  }

  function checkAutoReadOrders() {
    const url = window.location.href || "";
    if (!url.includes("order/upload") && !url.includes("order/add")) return;
    
    const isActive = localStorage.getItem('wqf_auto_read_active') === 'true';
    if (!isActive) return;

    const nextTime = parseInt(localStorage.getItem('wqf_auto_read_next_time') || '0');
    if (Date.now() >= nextTime) {
      const pdfs = document.querySelectorAll('a[href$=".pdf"]').length;
      const msg = new SpeechSynthesisUtterance(`Có ${pdfs} đơn hàng.`);
      msg.lang = 'vi-VN';
      window.speechSynthesis.speak(msg);

      const intervalMinutes = parseInt(localStorage.getItem('wqf_auto_read_interval') || '5');
      localStorage.setItem('wqf_auto_read_next_time', Date.now() + (intervalMinutes * 60000));
    }
  }

  function isPdfPrinted(url) {
    try {
      const printed = JSON.parse(localStorage.getItem('wqf_printed_pdfs') || '[]');
      return printed.includes(url);
    } catch(e) { return false; }
  }

  function markPdfAsPrinted(url) {
    try {
      let printed = JSON.parse(localStorage.getItem('wqf_printed_pdfs') || '[]');
      if (!printed.includes(url)) {
        printed.push(url);
        if (printed.length > 2000) printed = printed.slice(printed.length - 2000);
        localStorage.setItem('wqf_printed_pdfs', JSON.stringify(printed));
      }
    } catch(e) {}
  }

  function enhancePdfButtons() {
    const pdfLinks = document.querySelectorAll('.wrap_list_pr a[href$=".pdf"]');
    pdfLinks.forEach(link => {
      if (link.dataset.wqfPdfButtonsAdded) return;
      link.dataset.wqfPdfButtonsAdded = "true";
      
      const copyBtn = document.createElement('button');
      copyBtn.className = 'wqf-action-pdf-btn wqf-copy-pdf-btn';
      copyBtn.title = 'Copy PDF link';
      copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
      
      copyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const url = link.href;
        navigator.clipboard.writeText(url).then(() => {
          const originalHtml = copyBtn.innerHTML;
          copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="green" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          setTimeout(() => {
            copyBtn.innerHTML = originalHtml;
          }, 1500);
        });
      });

      const printBtn = document.createElement('button');
      printBtn.className = 'wqf-action-pdf-btn wqf-print-pdf-btn';
      printBtn.title = 'Print PDF';
      printBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>`;
      
      if (isPdfPrinted(link.href)) {
        printBtn.style.color = '#4f9d37';
      }
      
      printBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const url = link.href;
        let iframe = document.getElementById('wqf-print-iframe');
        if (!iframe) {
          iframe = document.createElement('iframe');
          iframe.id = 'wqf-print-iframe';
          iframe.style.display = 'none';
          document.body.appendChild(iframe);
        }
        
        printBtn.style.opacity = '0.5';
        printBtn.style.pointerEvents = 'none';
        
        iframe.onload = () => {
          setTimeout(() => {
            try {
              iframe.contentWindow.focus();
              iframe.contentWindow.print();
            } catch (err) {
              console.error('Print failed', err);
              window.open(url, '_blank').print();
            }
            markPdfAsPrinted(url);
            printBtn.style.color = '#4f9d37';
            printBtn.style.opacity = '1';
            printBtn.style.pointerEvents = 'auto';
          }, 500);
        };
        iframe.src = url;
      });
      
      const wrapper = document.createElement('span');
      wrapper.className = 'wqf-pdf-actions';
      wrapper.appendChild(copyBtn);
      wrapper.appendChild(printBtn);
      
      link.parentNode.insertBefore(wrapper, link.nextSibling);
    });
  }

  function readPrograms() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);

      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!legacy) return {};

      const programs = JSON.parse(legacy);
      writePrograms(programs);
      return programs;
    } catch (_) {
      return {};
    }
  }

  function writePrograms(value) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  }

  function removePanel() {
    const panel = document.getElementById(APP_ID);
    if (panel) panel.remove();
  }

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();
  }
})();
