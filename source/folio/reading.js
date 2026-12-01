
(() => {
  const root = document.documentElement;
  const toggle = document.querySelector("[data-reading-wide]");
  if (!toggle) return;
  const child = root.hasAttribute("data-roadbook-child");
  const handheld = matchMedia("(any-pointer:coarse)").matches && Math.min(screen.width,screen.height) <= 670;
  if (!child && !handheld) return;

  const readingSections = document.querySelectorAll("[data-guide-view],[data-reading-section],[data-day-page],main > section[id],main > footer[id]");
  const line = () => (document.querySelector(".mast")?.getBoundingClientRect().bottom || 0) + 18;

  function remember() {
    if (scrollY < 10) return {top:0};
    const start = line();
    const active = [...readingSections].findLast(section => section.id && section.getClientRects().length &&
      section.getBoundingClientRect().top <= start);
    if (!active) return {top:scrollY};
    const box = active.getBoundingClientRect();
    return {id:active.id,offset:Math.max(0,(start-box.top)/Math.max(1,box.height))};
  }

  function returnTo(bookmark) {
    const section = document.getElementById(bookmark.id);
    const box = section?.getBoundingClientRect();
    const top = box ? scrollY+box.top+box.height*bookmark.offset-line() : bookmark.top;
    scrollTo({top:top || 0,behavior:"instant"});
  }

  function showToggle(active, pending = false) {
    toggle.textContent = pending ? "打开中" : active ? "竖屏" : "横屏";
    toggle.setAttribute("aria-pressed",String(active));
    toggle.toggleAttribute("disabled",pending);
  }

  if (child) {
    const mediaRules = [];
    for (const stylesheet of document.styleSheets) {
      for (const rule of stylesheet.cssRules ?? []) {
        if (!(rule instanceof CSSMediaRule)) continue;
        const normal = rule.media.mediaText;
        const wide = normal.replace(/\((min|max)-width:\s*(\d+)px\)/g,(all,side,limit) => {
          if (Number(limit) > 730) return all;
          return side === "min" ? "(min-width:0px)" : "(max-width:0px)";
        });
        if (normal !== wide) mediaRules.push({rule,normal,wide});
      }
    }

    function setMode(active) {
      root.toggleAttribute("data-roadbook-wide",active);
      for (const sheet of mediaRules) sheet.rule.media.mediaText = active ? sheet.wide : sheet.normal;
      showToggle(active);
    }

    function restore(saved) {
      const slots = document.querySelectorAll("main details");
      saved.expanded.forEach((open,index) => { if (slots[index]) slots[index].open=open; });
      for (const {id,value,checked} of saved.fields) {
        const input = document.getElementById(id);
        if (!input) continue;
        input.value = value;
        if (checked !== null) input.checked = checked;
        input.dispatchEvent(new Event("input",{bubbles:true}));
        input.dispatchEvent(new Event("change",{bubbles:true}));
      }
      document.getElementById("route-atlas").dispatchEvent(new CustomEvent("roadbook:restore-map",{detail:saved.map}));
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.getElementById("postcard-stack").dispatchEvent(new CustomEvent("roadbook:restore-postcard",{detail:saved.postcard}));
        returnTo(saved.position);
      }));
    }
    const hash = parent.roadbookReadingStart?.hash;
    if (hash) history.replaceState(null,"","about:srcdoc" + hash);
    window.roadbookReadingFrame = {setMode,remember,returnTo,restore};
    setMode(true);
    toggle.hidden = false;
    toggle.addEventListener("click",() => parent.roadbookReadingToggle());
    document.addEventListener("DOMContentLoaded",() => parent.roadbookReadingFrameReady?.(),{once:true});
    return;
  }

  const inert = document.implementation.createHTMLDocument("");
  let template = inert.importNode(root,true);
  template.setAttribute("data-roadbook-child","");
  const base = inert.createElement("base");
  base.href = "about:srcdoc";
  template.querySelector("head").prepend(base);
  const localFolder = new URL(".",document.baseURI).href;
  let shell,frame,active = false,native = false,ready = false;

  function display() {
    if (!shell) return;
    shell.toggleAttribute("data-turned", active && matchMedia("(orientation:portrait)").matches);
  }

  async function enterFullscreen() {
    if (!root.requestFullscreen || !document.fullscreenEnabled) return;
    try {
      await root.requestFullscreen({navigationUI:"hide"});
      if (active) {
        native = true;
        await screen.orientation?.lock?.("landscape");
      }
    } catch {}
  }

  function leaveFullscreen() {
    if (!native) return;
    native = false;
    try { screen.orientation?.unlock?.(); } catch {}
    if (document.fullscreenElement === root) document.exitFullscreen?.().catch(() => {});
  }

  function openFrame() {
    const fields = [...document.querySelectorAll("main input[id],main select[id]")].map(node => ({
      id:node.id,value:node.value,checked:node.matches("[type=radio],[type=checkbox]") ? node.checked : null
    }));
    const saved = {position:remember(),hash:location.hash,
      expanded:[...document.querySelectorAll("main details")].map(node => node.open),fields,
      map:Number(document.getElementById("route-atlas").dataset.activeDay) || 1,
      postcard:Number(document.getElementById("postcard-stack").dataset.postcardIndex) || 0};
    window.roadbookReadingStart = saved;
    shell = document.createElement("div");
    shell.className = "roadbook-reading-shell";
    shell.hidden = true;
    frame = document.createElement("iframe");
    frame.title = "横竖屏路书";
    let source = "<!doctype html>\n" + template.outerHTML;
    if (location.protocol !== "file:") {
      source = source.replace(/(["'])(media\/[a-zA-Z0-9._/-]+)/g,(_,quote,path) => quote + new URL(path,localFolder).href);
      source = source.replace('href="offline.html"','href="' + new URL("offline.html",localFolder).href + '"');
    }
    frame.srcdoc = source;
    window.roadbookReadingFrameReady = () => {
      const api = frame.contentWindow?.roadbookReadingFrame;
      if (ready || !api) return;
      ready = true;
      template = null;
      api.setMode(active);
      shell.hidden = false;
      root.setAttribute("data-roadbook-frame-active","");
      display();
      api.restore(saved);
      frame.contentDocument.querySelector("[data-reading-wide]").focus({preventScroll:true});
      showToggle(active);
    };
    frame.addEventListener("load", () => {
      if (ready) return;
      window.roadbookReadingFrameReady();
      if (ready || frame.contentDocument?.URL === "about:blank") return;
      shell.remove();
      shell = null;
      frame = null;
      active = false;
      showToggle(false);
      leaveFullscreen();
    });
    shell.append(frame);
    document.body.append(shell);
    display();
  }

  window.roadbookReadingToggle = () => {
    if (shell && !ready) return;
    const api = frame?.contentWindow.roadbookReadingFrame;
    const position = api?.remember();
    active = !active;
    if (active) enterFullscreen();
    else leaveFullscreen();
    if (!frame) {
      showToggle(active,true);
      openFrame();
      return;
    }
    api.setMode(active);
    display();
    frame.contentWindow.requestAnimationFrame(() => api.returnTo(position));
  };
  addEventListener("resize",display,{passive:true});
  document.addEventListener("fullscreenchange",() => {
    if (native && !document.fullscreenElement && active) window.roadbookReadingToggle();
    display();
  });
  toggle.hidden = false;
  toggle.addEventListener("click",window.roadbookReadingToggle);
})();

