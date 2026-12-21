// Links remain ordinary in-page navigation without JavaScript.
const hashHandlers = [];
function tabs(root, isExamples, onChange = () => {}) {
  const items = Array.from(root.querySelectorAll("a"));
  const panels = items.map(a => document.getElementById(a.hash.slice(1)));
  root.setAttribute("role", "tablist");
  if (isExamples) {
    const grid = matchMedia("(max-width: 900px)");
    function updateLayout() {
      root.setAttribute("aria-orientation", grid.matches ? "horizontal" : "vertical");
    }
    updateLayout();
    grid.addEventListener("change", updateLayout);
  }

  function select(index) {
    items.forEach((a, i) => {
      a.setAttribute("aria-selected", String(i === index));
      a.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
  }

  function activate(index) {
    select(index);
    onChange(index);
    items[index].focus({preventScroll:true});
    if (isExamples) {
      // A shorter example can land entirely above the current scroll position.
      const {top, bottom} = panels[index].querySelector("h2").getBoundingClientRect();
      if (top < 0 || bottom > innerHeight) root.scrollIntoView({block:"start"});
      items[index].scrollIntoView({block:"nearest"});
    }
    if (isExamples || items.some(a => a.hash === location.hash)) {
      history.replaceState(null, "", items[index].hash);
    }
  }

  items.forEach((a, i) => {
    a.id = panels[i].id + "-tab";
    a.setAttribute("role", "tab");
    a.setAttribute("aria-controls", panels[i].id);
    panels[i].setAttribute("role", "tabpanel");
    panels[i].setAttribute("aria-labelledby", a.id);
    a.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activate(i);
    });
    a.addEventListener("keydown", event => {
      const keys = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:items.length-1, " ":i};
      if (isExamples && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        // Read the current grid even if a resize event hasn't fired yet.
        const columns = getComputedStyle(root).gridTemplateColumns;
        const rowStep = columns === "none" ? 1 : columns.split(" ").length;
        keys.ArrowUp = i - rowStep;
        keys.ArrowDown = i + rowStep;
      }
      const target = keys[event.key];
      if (target === undefined) return;
      event.preventDefault();
      activate((target + items.length) % items.length);
    });
  });

  function fromHash() {
    const index = items.findIndex(a => a.hash === location.hash);
    if (index < 0) return;
    select(index);
    onChange(index);
    requestAnimationFrame(() => (root.closest("li") || root).scrollIntoView({block:"start"}));
  }
  select(0);
  hashHandlers.push(fromHash);
  return select;
}

const copyLabels = [];
function addCopy(parent, source) {
  const button = document.createElement("button");
  button.className = "copy";
  button.type = "button";
  const refreshLabel = () => {
    button.title = "Copy " + source.textContent;
    button.setAttribute("aria-label", button.title);
  };
  refreshLabel();
  copyLabels.push(refreshLabel);
  button.innerHTML = '<svg aria-hidden="true"><use href="#copy"/></svg>';
  const icon = button.querySelector("use");
  const status = document.querySelector('[role="status"]');
  let timer;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(source.textContent);
      icon.setAttribute("href","#check");
      button.dataset.done = "";
      status.textContent = "Copied to clipboard";
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(source);
      status.textContent = "Command selected. Use your device’s copy command.";
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      icon.setAttribute("href","#copy");
      delete button.dataset.done;
      status.textContent = "";
    }, 1900);
  });
  parent.append(button);
}

for (const block of document.querySelectorAll(".snippet")) {
  const code = block.querySelector("code");
  addCopy(block, code);
}
for (const figure of document.querySelectorAll("figure")) {
  // Copying a command that reads a URL from the clipboard would replace the URL.
  const lines = figure.querySelectorAll(".local:not([data-reads-clipboard])");
  for (const line of lines) {
    if (lines.length === 1 && !figure.closest(".step")) {
      addCopy(figure.querySelector("figcaption"), line);
    } else {
      line.classList.add("with-copy");
      // A block command already supplies its own line break.
      if (line.nextSibling?.nodeType === Node.TEXT_NODE) {
        line.nextSibling.textContent = line.nextSibling.textContent.replace(/^\n/, "");
      }
      addCopy(line, line);
    }
  }
}

// Without JavaScript each walkthrough reads straight down the page.
function walkthrough(article) {
  const steps = article.querySelectorAll(".step");
  const controls = document.querySelector("#step-controls").content.firstElementChild.cloneNode(true);
  const back = controls.querySelector(".step-back");
  const next = controls.querySelector(".step-next");
  const count = controls.querySelector(".step-count");
  let current = 0;
  function show(index) {
    current = index;
    steps.forEach((step, i) => { step.hidden = i !== index; });
    back.disabled = index === 0;
    next.textContent = index === steps.length - 1 ? "Replay" : "Next";
    count.firstElementChild.textContent = `Step ${index + 1} of ${steps.length}`;
    count.lastElementChild.textContent = " — " + steps[index].querySelector("h3").textContent;
    if (controls.isConnected && steps[index].getBoundingClientRect().bottom > innerHeight) {
      article.querySelector("h2").scrollIntoView({block:"start"});
    }
  }
  back.addEventListener("click", () => {
    show(current - 1);
    if (back.disabled) next.focus({preventScroll:true});
  });
  next.addEventListener("click", () => show((current + 1) % steps.length));
  show(0);
  article.querySelector("h2").after(controls);
}
document.querySelectorAll(".walkthrough").forEach(walkthrough);
// Only public relay coordinates belong here. Build commands locally and keep
// example values out of the clipboard, even when editing a previously valid URL.
function relayCommands() {
  const builder = document.getElementById("relay-builder");
  const address = document.getElementById("relay-address");
  const hash = document.getElementById("relay-hash");
  const short = document.getElementById("relay-short");
  const feedback = document.getElementById("relay-feedback");
  const serve = document.getElementById("relay-serve");
  const join = document.getElementById("relay-join");
  function update() {
    const input = address.value.trim().toLowerCase();
    const match = /^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}ts\.net)(?::([1-9][0-9]{0,4}))?(?:\/v1\/swarm\/([0-9a-f]{64})|\/?)$/.exec(input);
    const validAddress = match && match[1].length <= 253 && (!match[2] || Number(match[2]) <= 65535);
    const embedded = match?.[3];
    hash.parentElement.hidden = Boolean(embedded);
    const digest = embedded || hash.value.trim().toLowerCase();
    const validHash = /^[0-9a-f]{64}$/.test(digest);
    const ready = validAddress && validHash;
    let message = "Enter both public values to enable copying. They stay in this tab. Never paste a pairing link here.";
    if (input && !validAddress) message = "Use the HTTPS address of your .ts.net relay or its full /v1/swarm/ URL.";
    else if (digest && !validHash) message = "Use the full 64 hexadecimal digits from the installer.";
    else if (ready) message = "Copy the command below. Both public values stay in this tab.";
    feedback.textContent = message;

    const origin = ready ? "https://" + match[1] + (match[2] ? ":" + match[2] : "") : "https://relay.example.ts.net";
    const pin = ready ? digest : "92b8…e314";
    const selection = short.checked
      ? " --swarm " + origin + "/v1/swarm/" + pin
      : " --swarm 'magnet:?xt=urn:aih:swarm:" + pin + "&x.aih.bootstrap=" + origin + "'";
    serve.querySelector(".swarm").textContent = selection;
    join.querySelector(".swarm").textContent = short.checked ? "" : selection;
    serve.querySelector(".copy").hidden = !ready;
    join.querySelector(".copy").hidden = !ready && !short.checked;
    copyLabels.forEach(refresh => refresh());
  }
  builder.addEventListener("input", update);
  update();
  builder.hidden = false;
}
relayCommands();


// The quick install sets both ends. Setup also supports a mixed pair of machines.
tabs(document.querySelector(".tabs"), true);
const windowsTab = 2;
const clientText = Array.from(document.querySelectorAll("[data-powershell]"),
  element => ({element, original:element.textContent}));
function useHost(index) {
  const windows = index === windowsTab;
  document.querySelectorAll(".windows-host").forEach(el => { el.hidden = !windows; });
  document.querySelectorAll(".unix-host").forEach(el => { el.hidden = windows; });
  document.querySelectorAll(".host-pipe").forEach(el => {
    el.textContent = windows ? String.raw` --socket \\.\pipe\aih-cli` : "";
  });
  copyLabels.forEach(refresh => refresh());
}
function useLaptop(index) {
  for (const {element, original} of clientText) {
    element.textContent = index === windowsTab ? element.dataset.powershell : original;
  }
  copyLabels.forEach(refresh => refresh());
}
const selectInstall = tabs(document.querySelector(".install-platform"), false, index => {
  selectHost(index);
  useHost(index);
  selectLaptop(index);
  useLaptop(index);
});
const selectHost = tabs(document.querySelector(".host-platform"), false, index => {
  selectInstall(index);
  useHost(index);
});
const selectLaptop = tabs(document.querySelector(".laptop-platform"), false, useLaptop);
function followHash() {
  for (const handler of hashHandlers) handler();
}
followHash();
window.addEventListener("hashchange", followHash);
