(() => {
  const stack = document.getElementById("postcard-stack");
  const pane = stack.querySelector(".postcard-scroll");
  const cards = [...stack.querySelectorAll("[data-postcard]")];
  const count = document.getElementById("postcard-count");
  let active = -1;
  let frame = 0;
  let drag;
  let ignoreClickUntil = 0;
  const clamp = index => Math.max(0,Math.min(cards.length-1,index));

  function show(index) {
    if (index === active) return;
    active = index;
    stack.dataset.postcardIndex = index;
    for (const [position,card] of cards.entries()) {
      const offset = position-index;
      card.dataset.position = offset < 0 ? "past" : offset === 0 ? "front" : offset === 1 ? "next" : "behind";
      card.inert = offset !== 0;
    }
    count.textContent = (index+1) + " / " + cards.length;
  }

  function scrollToCard(index,behavior) {
    index = clamp(index);
    pane.scrollTo({top:index*pane.clientHeight,behavior});
    if (behavior === "instant") show(index);
  }

  function sync() {
    frame = 0;
    if (!pane.clientHeight) return;
    show(clamp(Math.round(pane.scrollTop/pane.clientHeight)));
  }

  stack.setAttribute("data-ready","");
  pane.tabIndex = 0;
  pane.addEventListener("scroll",() => {
    if (!frame) frame = requestAnimationFrame(sync);
  },{passive:true});
  pane.addEventListener("keydown",event => {
    if (event.target !== pane || event.altKey || event.ctrlKey || event.metaKey) return;
    const movement = {ArrowUp:active-1,ArrowDown:active+1,ArrowLeft:active-1,ArrowRight:active+1,Home:0,End:cards.length-1}[event.key];
    if (movement === undefined) return;
    event.preventDefault();
    scrollToCard(movement,"smooth");
  });
  pane.addEventListener("pointerdown",event => {
    if (event.pointerType === "touch" || !event.isPrimary || event.button !== 0) return;
    drag = {pointer:event.pointerId,y:event.clientY,start:pane.scrollTop,moved:false};
  });
  pane.addEventListener("pointermove",event => {
    if (drag?.pointer !== event.pointerId) return;
    const travel = drag.y - event.clientY;
    if (!drag.moved && Math.abs(travel)<9) return;
    if (!drag.moved) {
      drag.moved = true;
      pane.setPointerCapture(event.pointerId);
      stack.setAttribute("data-dragging","");
    }
    pane.scrollTop = drag.start+travel*1.8;
  });
  function finish(event) {
    if (drag?.pointer !== event.pointerId) return;
    if (drag.moved) {
      const initial = clamp(Math.round(drag.start/pane.clientHeight));
      const travel = drag.y-event.clientY;
      const next = Math.abs(travel)>28 ? initial+Math.sign(travel) : initial;
      stack.removeAttribute("data-dragging");
      scrollToCard(next,"smooth");
      ignoreClickUntil = performance.now()+240;
    }
    drag = undefined;
  }
  pane.addEventListener("pointerup",finish);
  pane.addEventListener("pointercancel",finish);
  pane.addEventListener("lostpointercapture",finish);
  stack.addEventListener("click",event => {
    if (event.detail && performance.now() < ignoreClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  pane.addEventListener("click",() => cards[active].querySelector(".image-opener").click());
  stack.addEventListener("dragstart",event => event.preventDefault());
  stack.addEventListener("roadbook:restore-postcard",event => scrollToCard(event.detail,"instant"));
  let height = pane.clientHeight;
  if ("ResizeObserver" in window) new ResizeObserver(() => {
    if (!pane.clientHeight || pane.clientHeight === height) return;
    height = pane.clientHeight;
    requestAnimationFrame(() => scrollToCard(active,"instant"));
  }).observe(pane);
  show(0);
})();
