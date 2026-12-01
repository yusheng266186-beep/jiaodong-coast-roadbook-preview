(() => {
  const atlas = document.getElementById("route-atlas");
  const board = atlas.querySelector(".coast-map-board");
  const canvas = board.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const {window:[west, south, east, north], coast} = JSON.parse(document.getElementById("coast-data").textContent);
  const pins = new Map(Array.from(board.querySelectorAll("[data-stop]"), (pin) => [pin.dataset.stop, pin]));
  const legs = [["qingdao","weihai"],["weihai","yantai"],["yantai","penglai"]];

  const relief = board.querySelector(".coast-relief");
  let mapFrame;
  function refreshMap() {
    if (!mapFrame) mapFrame = requestAnimationFrame(drawMap);
  }

  function drawMap() {
    mapFrame = null;
    const width = board.clientWidth;
    const height = board.clientHeight;
    if (!ctx || !width || !height) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const targetWidth = Math.round(width * ratio);
    const targetHeight = Math.round(height * ratio);
    if (canvas.width !== targetWidth) canvas.width = targetWidth;
    if (canvas.height !== targetHeight) canvas.height = targetHeight;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const project = ([lon,lat]) => [(lon-west)/(east-west)*width,(north-lat)/(north-south)*height];

    const sea = ctx.createLinearGradient(0,0,width,height);
    sea.addColorStop(0,"#e1eee4");
    sea.addColorStop(.51,"#b8d6d0");
    sea.addColorStop(1,"#83afae");
    ctx.fillStyle = sea;
    ctx.fillRect(0,0,width,height);

    const outline = new Path2D();
    for (const ring of coast) {
      outline.moveTo(...project(ring[0]));
      for (const point of ring.slice(1)) outline.lineTo(...project(point));
      outline.closePath();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "#e6efe057";
    ctx.lineWidth = 7;
    ctx.stroke(outline);
    ctx.strokeStyle = "#d9e9dcbb";
    ctx.lineWidth = 3;
    ctx.stroke(outline);

    ctx.save();
    ctx.clip(outline,"evenodd");
    ctx.fillStyle = "#ede2c2";
    ctx.fillRect(0,0,width,height);
    if (relief.naturalWidth > 0) ctx.drawImage(relief,0,0,width,height);
    ctx.restore();
    ctx.strokeStyle = "#647c6b";
    ctx.lineWidth = .85;
    ctx.stroke(outline);

    const active = board.querySelector("[aria-current]")?.dataset.stop;
    const pinPoint = key => [Number(pins.get(key).dataset.x)/100*width,Number(pins.get(key).dataset.y)/100*height];
    ctx.lineCap = "round";
    for (const [from,to] of legs) {
      const emphasized = active === to || active === "qingdao" && from === "qingdao";
      ctx.beginPath();
      ctx.moveTo(...pinPoint(from));
      ctx.lineTo(...pinPoint(to));
      ctx.setLineDash([]);
      ctx.strokeStyle = "#fbf1dcdf";
      ctx.lineWidth = emphasized ? 5 : 3;
      ctx.stroke();
      ctx.setLineDash(to === "penglai" ? [1,4] : [6,3.4]);
      ctx.strokeStyle = emphasized ? "#99543b" : "#506c5e";
      ctx.lineWidth = emphasized ? 2.3 : 1.35;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  if (ctx) {
    refreshMap();
    relief.addEventListener("load",refreshMap);
    document.getElementById("route-summary").addEventListener("toggle",event => {
      if (event.currentTarget.open) relief.loading = "eager";
      refreshMap();
    });
    new MutationObserver(refreshMap).observe(atlas,{attributeFilter:["data-active-day"]});
    if ("ResizeObserver" in window) new ResizeObserver(refreshMap).observe(board);
    else window.addEventListener("resize",refreshMap);
  }

  for (const clock of document.querySelectorAll("[data-clock]")) {
    const slider = clock.querySelector("input");
    const time = clock.querySelector("[data-clock-time]");
    const name = clock.querySelector("[data-clock-name]");
    const details = clock.querySelector("[data-clock-link]");
    const marks = Array.from(clock.querySelectorAll(".time-mark"), (node) => ({
      node, minute: Number(node.dataset.minute), stamp: node.dataset.stamp,
      name: node.dataset.name, event: node.dataset.event
    }));
    let selected = -1;

    function preview(index) {
      if (index === selected) return;
      marks[selected]?.node.removeAttribute("data-active");
      selected = index;
      const mark = marks[selected];
      mark.node.setAttribute("data-active", "");
      time.textContent = mark.stamp;
      time.dateTime = mark.stamp;
      name.textContent = mark.name;
      details.href = "#" + mark.event;
      details.setAttribute("aria-label", "展开" + mark.name);
      slider.setAttribute("aria-valuetext", mark.stamp + " " + mark.name);
    }

    slider.addEventListener("input", () => {
      let index = marks.findIndex((mark) => mark.minute >= slider.valueAsNumber);
      if (index < 0) index = marks.length - 1;
      const earlier = marks[index - 1];
      if (earlier && slider.valueAsNumber - earlier.minute < marks[index].minute - slider.valueAsNumber) index--;
      preview(index);
    });
    slider.addEventListener("change", () => { slider.value = marks[selected].minute; });
    slider.addEventListener("keydown", (event) => {
      const direction = {ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[event.key];
      if (!direction || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(marks.length - 1, selected + direction));
      slider.value = marks[index].minute;
      preview(index);
    });
    preview(0);
  }

  const track = document.getElementById("scene-track");
  const scenes = Array.from(track.children);
  const sceneCaption = document.querySelector(".scene-position");
  const sceneButtons = Array.from(document.querySelectorAll("[data-scene-step]"));
  const sceneOffset = (card) => card.offsetLeft - scenes[0].offsetLeft;
  let currentScene = 0;

  function syncSceneTrack() {
    const limit = track.scrollWidth - track.clientWidth;
    const offset = track.scrollLeft;
    if (limit < 2 || offset <= 1) currentScene = 0;
    else if (offset >= limit - 1) currentScene = scenes.length - 1;
    else currentScene = scenes.reduce((closest, card, index) =>
      Math.abs(sceneOffset(card) - offset) < Math.abs(sceneOffset(scenes[closest]) - offset) ? index : closest, 0
    );
    track.closest(".scenes").toggleAttribute("data-overflow", limit >= 2);
    track.tabIndex = limit >= 2 ? 0 : -1;
    sceneButtons[0].disabled = offset <= 1;
    sceneButtons[1].disabled = limit < 2 || offset >= limit - 1;
    const label = `${currentScene + 1} / ${scenes.length}`;
    if (sceneCaption.textContent !== label) sceneCaption.textContent = label;
  }

  for (const button of sceneButtons) {
    button.addEventListener("click", () => {
      const next = Math.min(scenes.length - 1, Math.max(0, currentScene + Number(button.dataset.sceneStep)));
      track.scrollTo({left:sceneOffset(scenes[next]),behavior:"smooth"});
    });
  }
  track.addEventListener("scroll", syncSceneTrack, {passive:true});
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(syncSceneTrack).observe(track);
  syncSceneTrack();


  const viewer = document.getElementById("image-viewer");
  if (typeof viewer.showModal !== "function") return;
  const sheet = viewer.querySelector(".viewer-picture");
  const picture = sheet.querySelector("img");
  const title = document.getElementById("viewer-title");
  const count = document.getElementById("viewer-count");
  const source = document.getElementById("viewer-source");
  const close = viewer.querySelector(".viewer-close");
  const mode = viewer.querySelector(".viewer-mode");
  const detail = viewer.querySelector(".viewer-detail");
  const phone = matchMedia("(any-pointer:coarse) and (max-width:700px), (any-pointer:coarse) and (max-height:500px)");
  const frames = [...document.querySelectorAll("figure[data-art]")];
  const artByKey = new Map(frames.map(frame => [frame.dataset.art,frame]));
  const buttons = [...viewer.querySelectorAll("[data-viewer-step]")];
  let group = [];
  let index = 0;
  let opener;
  let gesture;
  let imageRevision = 0;

  function setScale(actual) {
    viewer.dataset.scale = actual ? "actual" : "fit";
    detail.textContent = actual ? "适应屏幕" : "原尺寸";
    detail.setAttribute("aria-pressed",String(actual));
    sheet.tabIndex = actual ? 0 : -1;
    sheet.scrollLeft = actual ? (sheet.scrollWidth-sheet.clientWidth)/2 : 0;
    sheet.scrollTop = actual ? (sheet.scrollHeight-sheet.clientHeight)/2 : 0;
    updateTools();
  }

  function updateTools() {
    const wide = viewer.dataset.view === "wide";
    const actual = viewer.dataset.scale === "actual";
    mode.textContent = phone.matches ? (wide ? "返回预览" : "横屏看图") : (actual ? "适应屏幕" : "原尺寸");
    mode.setAttribute("aria-pressed",String(phone.matches ? wide : actual));
    detail.hidden = !wide;
  }

  function show(next) {
    const selected = Math.max(0,Math.min(next,group.length - 1));
    if (!group[selected]) return;
    index = selected;
    const {title:label,credit,alt,src} = group[index];
    title.textContent = label;
    count.textContent = index+1 + " / " + group.length;
    buttons[0].disabled = index === 0;
    buttons[1].disabled = index === group.length-1;
    count.parentElement.hidden = group.length < 2;
    source.textContent = credit || "";
    source.hidden = !credit;
    picture.alt = alt || label;
    picture.src = src;
    const revision = ++imageRevision;
    picture.decode().then(() => {
      if (revision !== imageRevision || !viewer.open) return;
      setScale(viewer.dataset.scale === "actual");
      picture.animate?.([{opacity:.62},{opacity:1}],{duration:260,easing:"cubic-bezier(.22,.68,.23,1)"});
    }).catch(() => {});
  }

  function toPhoto(frame) {
    const art = frame.querySelector("img");
    return {src:art.currentSrc || art.src,title:frame.dataset.artTitle,alt:art.alt,credit:frame.querySelector(".image-source")?.textContent};
  }

  function open(photos, start, control) {
    if (viewer.open || !photos.length) return;
    group = photos;
    opener = control;
    viewer.dataset.view = "preview";
    viewer.showModal();
    setScale(false);
    show(start);
    close.focus({preventScroll:true});
  }

  for (const frame of frames) {
    const button = frame.querySelector(".image-opener");
    button.hidden = false;
    button.addEventListener("click",() => {
      const film = frame.closest("[data-film]");
      const collection = film ? [...film.querySelectorAll("figure[data-art]")] : [frame];
      open(collection.map(toPhoto),collection.indexOf(frame),button);
    });
  }
  for (const button of document.querySelectorAll("[data-art-open]")) {
    const frame = artByKey.get(button.dataset.artOpen);
    if (!frame) continue;
    button.hidden = false;
    button.addEventListener("click",() => open([toPhoto(frame)],0,button));
  }
  window.addEventListener("roadbook:open-images",event => {
    const {photos,index,opener} = event.detail;
    open(photos,index,opener);
  });
  mode.addEventListener("click",() => {
    if (phone.matches) {
      viewer.dataset.view = viewer.dataset.view === "wide" ? "preview" : "wide";
      setScale(false);
    } else setScale(viewer.dataset.scale !== "actual");
  });
  detail.addEventListener("click",() => setScale(viewer.dataset.scale !== "actual"));
  phone.addEventListener("change",updateTools);
  close.addEventListener("click",() => viewer.close());
  viewer.addEventListener("close",() => {
    gesture = null;
    viewer.dataset.view = "preview";
    viewer.dataset.scale = "fit";
    opener?.focus({preventScroll:true});
  });
  viewer.addEventListener("click",event => {
    if (event.target === viewer) {
      const box = viewer.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
    }
    const step = event.target.closest("[data-viewer-step]");
    if (step) show(index + Number(step.dataset.viewerStep));
  });
  viewer.addEventListener("keydown",event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const map = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const move = map[event.key];
    if (!move) return;
    if (viewer.dataset.scale === "actual" && document.activeElement === sheet) {
      event.preventDefault();
      sheet.scrollBy({left:move[0]*80,top:move[1]*80,behavior:"instant"});
    } else if (move[0] && group.length > 1) {
      event.preventDefault();
      show(index+move[0]);
    }
  });

  function point(event) {
    const turned = viewer.dataset.view === "wide" && matchMedia("(orientation:portrait)").matches;
    return turned ? [event.clientY,-event.clientX] : [event.clientX,event.clientY];
  }
  sheet.addEventListener("pointerdown",event => {
    if (!event.isPrimary || event.button !== 0) return;
    const pan = viewer.dataset.scale === "actual";
    if (!pan && event.pointerType !== "touch") return;
    const [x,y] = point(event);
    gesture = {id:event.pointerId,x,y,pan,left:sheet.scrollLeft,top:sheet.scrollTop};
    if (pan || viewer.dataset.view === "wide") sheet.setPointerCapture(event.pointerId);
  });
  sheet.addEventListener("pointermove",event => {
    if (gesture?.id !== event.pointerId || !gesture.pan) return;
    const [x,y] = point(event);
    sheet.scrollLeft = gesture.left + gesture.x - x;
    sheet.scrollTop = gesture.top + gesture.y - y;
  });
  sheet.addEventListener("pointerup",event => {
    if (gesture?.id !== event.pointerId) return;
    const [x,y] = point(event);
    const distance = x-gesture.x;
    if (!gesture.pan && Math.abs(distance)>42 && Math.abs(distance)>Math.abs(y-gesture.y)*1.5) show(index + (distance<0 ? 1 : -1));
    gesture = null;
  });
  sheet.addEventListener("pointercancel",() => { gesture=null; });
})();

