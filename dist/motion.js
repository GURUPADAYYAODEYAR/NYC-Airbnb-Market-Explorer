"use strict";

const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
const motionProgress=document.querySelector(".reading-progress");
let motionObserver;
let progressFrame;

function syncProgress() {
  const root=document.documentElement;
  const distance=root.scrollHeight-root.clientHeight;
  const progress=distance>0?Math.max(0,Math.min(1,root.scrollTop/distance)):0;
  motionProgress.style.setProperty("--reading-progress",progress);
  progressFrame=undefined;
}

function queueProgress() {
  if(progressFrame===undefined) progressFrame=requestAnimationFrame(syncProgress);
}

function prepareMotion(content,reason,route) {
  motionObserver?.disconnect();
  content.dataset.motion=reason;
  queueProgress();
  if(reducedMotion.matches || !("IntersectionObserver" in window)) return;
  const items=[...content.querySelectorAll(".metric,.panel")].filter(item=>!item.matches(".filters"));
  motionObserver=new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(!entry.isIntersecting) continue;
      entry.target.classList.add("motion-visible");
      motionObserver.unobserve(entry.target);
    }
  },{threshold:.15});
  for(const item of items) motionObserver.observe(item);
  if(route==="map") content.querySelector(".map-toolbar")?.classList.add("motion-visible");
}

function pulseUpdate(element) {
  if(reducedMotion.matches || !element?.animate) return;
  element.getAnimations().filter(animation=>animation.id==="selection-pulse").forEach(animation=>animation.cancel());
  const animation=element.animate([
    {opacity:.86,transform:"translateY(3px)",boxShadow:"inset 0 0 0 1px #c4b1ff9c"},
    {opacity:1,transform:"translateY(0)",boxShadow:"inset 0 0 0 1px #c4b1ff00"}
  ],{duration:260,easing:"cubic-bezier(.2,.65,.3,1)"});
  animation.id="selection-pulse";
}

function moveSortedItems(previous,selector,keyFor,update) {
  const enabled=!reducedMotion.matches&&Boolean(Element.prototype.animate);
  const previousPositions=new Map();
  if(enabled) for(const item of previous.querySelectorAll(selector)) {
    previousPositions.set(keyFor(item),item.getBoundingClientRect().top);
  }

  const current=update();
  if(!enabled) return;
  for(const item of current.querySelectorAll(selector)) {
    const previousTop=previousPositions.get(keyFor(item));
    const distance=previousTop===undefined?null:previousTop-item.getBoundingClientRect().top;
    if(distance===0) continue;
    item.animate(distance===null?[
      {opacity:.58,transform:"translateY(5px)"},
      {opacity:1,transform:"translateY(0)"}
    ]:[
      {transform:"translateY("+distance+"px)"},
      {transform:"translateY(0)"}
    ],{duration:distance===null?240:340,easing:"cubic-bezier(.22,.68,.25,1)"});
  }
}

window.addEventListener("scroll",queueProgress,{passive:true});
window.addEventListener("resize",queueProgress,{passive:true});
document.fonts?.ready.then(queueProgress);
