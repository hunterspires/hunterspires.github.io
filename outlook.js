"use strict";
(() => {
  const box=document.querySelector(".outlook");
  const toggles=[...box.querySelectorAll(".switch button")];
  const cards=toggles.map(b=>document.getElementById(b.getAttribute("aria-controls")));
  const rail=box.querySelector(".slides");
  let active=0;
  function show(index){
    active=Math.max(0,Math.min(cards.length-1,index));
    index=active;
    rail.style.transform="translateX("+(-100*index)+"%)";
    box.classList.toggle("tides",!!index);
    toggles.forEach((toggle,i)=>{
      toggle.setAttribute("aria-pressed",String(i===index));
      cards[i].inert=i!==index;
    });
  }
  toggles.forEach((b,i)=>b.onclick=()=>show(i));
  box.addEventListener("keydown",event=>{
    if(!["ArrowLeft","ArrowRight"].includes(event.key))return;
    event.preventDefault();
    show(active+(event.key==="ArrowRight"?1:-1));
    toggles[active].focus();
  });
  let origin=null,block=false;
  box.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    origin={x:e.clientX,y:e.clientY};
    block=false;
    if(e.target.setPointerCapture)e.target.setPointerCapture(e.pointerId);
  };
  box.onpointercancel=()=>{origin=null};
  box.onpointerup=e=>{
    if(!origin)return;
    const dx=e.clientX-origin.x,dy=e.clientY-origin.y;
    origin=null;
    if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(dy)*1.25){
      block=true;
      show(active+(dx<0?1:-1));
    }
  };
  box.addEventListener("click",e=>{
    if(block&&e.detail){e.preventDefault();e.stopPropagation();block=false}
  },true);
  let sum=0,previous=0,switched=false;
  box.addEventListener("wheel",e=>{
    if(e.ctrlKey)return;
    const horizontal=Math.abs(e.deltaX)>Math.abs(e.deltaY);
    const delta=horizontal?e.deltaX:e.deltaY;
    if(!delta)return;
    if(e.timeStamp-previous>180 || Math.sign(delta)!==Math.sign(sum)){
      sum=0; switched=false;
    }
    previous=e.timeStamp;
    if(!switched && (delta>0?active===cards.length-1:active===0))return;
    e.preventDefault();
    sum+=delta*(e.deltaMode===1?18:e.deltaMode===2?300:1);
    if(!switched && Math.abs(sum)>=16){
      switched=true;
      show(active+(sum>0?1:-1));
    }
  },{passive:false});
  const chosen=document.getElementById("chosen");
  function dateLabel(){
    chosen.hidden=chosen.textContent==="Today";
    cards[0].setAttribute("aria-label",chosen.textContent+", sunrise "+document.getElementById("rise").textContent+", sunset "+document.getElementById("set").textContent);
  }
  new MutationObserver(dateLabel).observe(chosen,{childList:true});
  dateLabel();show(location.hash==="#weather"?2:0);box.hidden=false;
})();
