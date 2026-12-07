"use strict";

let activeMenu;
let activeTrigger;
let menuCount=0;

function closeFilterMenu() {
  if(activeMenu?.matches(":popover-open")) activeMenu.hidePopover();
  activeMenu=undefined;
  activeTrigger=undefined;
}

function positionFilterMenu(menu,trigger) {
  const box=trigger.getBoundingClientRect();
  const width=Math.min(Math.max(box.width,225),innerWidth-24);
  const above=box.top-12;
  const below=innerHeight-box.bottom-12;
  const up=below<200&&above>below;
  menu.dataset.side=up?"up":"down";
  menu.style.width=width+"px";
  menu.style.left=Math.max(12,Math.min(box.left,innerWidth-width-12))+"px";
  menu.style.maxHeight=Math.min(320,Math.max(60,up?above:below))+"px";
  menu.style.top=up?"auto":(box.bottom+6)+"px";
  menu.style.bottom=up?(innerHeight-box.top+6)+"px":"auto";
}

function enhanceFilters(root) {
  if(!HTMLElement.prototype.showPopover) return;
  for(const select of root.querySelectorAll("select[data-key]")) {
    const label=select.parentElement;
    const id="filter-menu-"+(++menuCount);
    const caption=document.createElement("span");
    caption.id=id+"-label";
    caption.textContent=label.firstChild.textContent;
    label.firstChild.replaceWith(caption);
    const control=document.createElement("div");
    control.className="custom-filter";
    label.replaceWith(control);
    control.append(caption,select);
    caption.className="filter-caption";
    select.hidden=true;

    const trigger=document.createElement("button");
    trigger.type="button";
    trigger.className="filter-trigger";
    trigger.dataset.selectFor=select.dataset.key;
    trigger.setAttribute("role","combobox");
    trigger.setAttribute("aria-labelledby",caption.id);
    trigger.setAttribute("aria-expanded","false");
    trigger.setAttribute("aria-controls",id);
    const value=document.createElement("span");
    value.className="filter-value";
    const chevron=document.createElement("span");
    chevron.className="filter-chevron";
    chevron.setAttribute("aria-hidden","true");
    trigger.append(value,chevron);

    const menu=document.createElement("div");
    menu.id=id;
    menu.className="filter-menu";
    menu.popover="auto";
    menu.setAttribute("role","listbox");
    menu.setAttribute("aria-labelledby",caption.id);
    const options=[...select.options].map((option,index)=>{
      const item=document.createElement("div");
      item.id=id+"-"+index;
      item.className="filter-option";
      item.setAttribute("role","option");
      item.textContent=option.text;
      item.addEventListener("mousedown",event=>event.preventDefault());
      item.addEventListener("click",()=>choose(index));
      menu.append(item);
      return item;
    });
    control.append(trigger,menu);
    let cursor=select.selectedIndex;
    let typeahead="";
    let lastKey=0;

    function mark(index) {
      if(!options.length) return;
      cursor=Math.max(0,Math.min(options.length-1,index));
      for(const [i,option] of options.entries()) option.classList.toggle("is-active",i===cursor);
      trigger.setAttribute("aria-activedescendant",options[cursor].id);
      const option=options[cursor];
      const top=option.offsetTop, bottom=top+option.offsetHeight;
      if(top<menu.scrollTop) menu.scrollTop=top;
      else if(bottom>menu.scrollTop+menu.clientHeight) menu.scrollTop=bottom-menu.clientHeight;
    }

    function update() {
      value.textContent=select.selectedOptions[0]?.text||"Choose an option";
      for(const [index,option] of options.entries()) option.setAttribute("aria-selected",String(index===select.selectedIndex));
    }

    function open() {
      closeFilterMenu();
      positionFilterMenu(menu,trigger);
      menu.showPopover();
      activeMenu=menu;
      activeTrigger=trigger;
      trigger.setAttribute("aria-expanded","true");
      mark(select.selectedIndex);
    }

    function choose(index) {
      if(!options[index]) return;
      const changed=select.selectedIndex!==index;
      select.selectedIndex=index;
      update();
      closeFilterMenu();
      trigger.focus({preventScroll:true});
      if(changed) select.dispatchEvent(new Event("change",{bubbles:true}));
    }

    trigger.addEventListener("click",()=>menu.matches(":popover-open")?closeFilterMenu():open());
    menu.addEventListener("toggle",()=>{
      if(menu.matches(":popover-open")) return;
      trigger.setAttribute("aria-expanded","false");
      trigger.removeAttribute("aria-activedescendant");
      if(activeMenu===menu) {activeMenu=undefined;activeTrigger=undefined;}
    });
    trigger.addEventListener("keydown",event=>{
      const expanded=menu.matches(":popover-open");
      const {key}=event;
      if(key==="Escape"&&expanded) {
        event.preventDefault();
        event.stopPropagation();
        closeFilterMenu();
      } else if(key==="Tab"&&expanded) {
        closeFilterMenu();
      } else if(["ArrowDown","ArrowUp","Home","End"].includes(key)) {
        event.preventDefault();
        if(!expanded) open();
        mark(key==="Home"?0:key==="End"?options.length-1:
          (expanded?cursor+(key==="ArrowDown"?1:-1):select.selectedIndex));
      } else if((key==="Enter"||key===" ")&&expanded) {
        event.preventDefault();
        choose(cursor);
      } else if(key.length===1&&key!==" "&&!event.ctrlKey&&!event.metaKey&&!event.altKey) {
        event.preventDefault();
        if(!expanded) open();
        typeahead=(performance.now()-lastKey>650?"":typeahead)+key.toLowerCase();
        lastKey=performance.now();
        const match=options.findIndex(item=>item.textContent.toLowerCase().startsWith(typeahead));
        if(match>=0) mark(match);
      }
    });
    select.addEventListener("sync-filter",update);
    update();
  }
}

window.addEventListener("scroll",()=>{
  if(!activeMenu||!activeTrigger) return;
  const box=activeTrigger.getBoundingClientRect();
  if(box.bottom<=0||box.top>=innerHeight) closeFilterMenu();
  else positionFilterMenu(activeMenu,activeTrigger);
},{passive:true});
window.addEventListener("resize",closeFilterMenu,{passive:true});
