"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const fmt = (options, lang="en-US") => new Intl.DateTimeFormat(lang,{timeZone:"America/New_York",...options});
  const iso=fmt({},"sv-SE"), clock=fmt({hour:"numeric",minute:"2-digit"}), date=fmt({month:"short",day:"numeric"});
  const H=3600000, card=$("water"), modal=$("marine"), slider=$("at"), tabs=[...$("days").children];
  const tideURL="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?";
  const gridURL="https://api.weather.gov/gridpoints/TBW/66,68";
  let tides=[],grid=null, start,end,dayIndex=0,follow=true,dayKey="",busy=false,last=0;
  // Find midnight from local calendar dates, including 23- and 25-hour days.
  function midnight(key) {
    let t=Date.parse(key+"T00:00Z");
    while(iso.format(t)!==key)t+=H;
    return t;
  }
  function dateAt(offset) {
    return iso.format(Date.parse(dayKey+"T12:00Z")+offset*24*H);
  }
  function samples(field, unit) {
    if(field?.uom!==unit)return [];
    return field.values.map(({validTime,value})=>{
      const [when,duration]=validTime.split("/");
      const match=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
      if(!match||!Number.isFinite(value))return null;
      const [,d=0,h=0,m=0,s=0]=match, from=Date.parse(when);
      return {from,to:from+H*(24*d+Number(h)+m/60+s/3600),value};
    }).filter(Boolean);
  }
  function weather(t) {
    const read=k=>grid && Date.now()-grid.issue<12*H ? grid[k].find(p=>p.from<=t&&t<p.to)?.value : null;
    const knots=v=>v==null?"—":Math.round(v/1.852)+" kt";
    const dir=read("direction"),wave=read("wave"),period=read("period"),wind=read("wind");
    const compass="N NE E SE S SW W NW".split(" ");
    const air=read("air"),rain=read("rain");
    return {air:air==null?"—":Math.round(air*1.8+32)+"°F",rain:rain==null?"—":Math.round(rain)+"%",wave:wave==null?"—":+(wave/0.3048).toFixed(1)+" ft",
      period:period==null?"—":Math.round(period)+" s", wind:knots(wind),gust:knots(read("gust")),
      speed:(dir==null||!wind?"":compass[Math.round(dir/45)%8]+" ")+knots(wind)};
  }
  let station=null;
  const observationURL=tideURL+new URLSearchParams({product:"water_temperature",application:"HS_Sarasota",date:"latest",station:"8726384",time_zone:"gmt",units:"english",format:"json"});
  function useStation(response){
    const row=response?.data?.at(-1);
    if(response?.metadata?.id!=="8726384" || !row?.v || row.f?.includes("1"))return;
    const time=Date.parse(row.t.replace(" ","T")+"Z"), value=Number(row.v);
    if(Number.isFinite(time)&&Number.isFinite(value)&&time<=Date.now()+60000&&(!station||time>station.time))station={time,value};
  }
  function conditions(){
    const now=Date.now(),current=weather(now);
    const fresh=station&&now-station.time<2*H;
    $("waterReading").textContent=$("tempSea").textContent=fresh?station.value.toFixed(1)+"°F":"—";
    $("observed").textContent=fresh?date.format(station.time)+" · "+clock.format(station.time):"Reading unavailable";
    $("tempAir").textContent=current.air;
    $("windNow").textContent=current.speed;
    const hours=Number($("ahead").value),time=now+hours*H,w=weather(time);
    const label=hours?(iso.format(time)===iso.format(now)?"Today":"Tomorrow")+" · "+clock.format(time):"Now · "+clock.format(now);
    $("forecastTime").textContent=label;
    $("ahead").setAttribute("aria-valuetext",label);
    for(const [id,key] of Object.entries({air:"air",rain:"rain",breeze:"speed",gusts:"gust",swell:"wave",interval:"period"}))$(id).textContent=w[key];
    $("issued").textContent=grid&&now-grid.issue<12*H?"NWS forecast updated "+date.format(grid.issue)+" · "+clock.format(grid.issue)+" ET. Move the slider to explore the next 24 hours.":"Forecast unavailable";
  }
  $("ahead").oninput=conditions;
  $("weather").onclick=()=>{$("ahead").value=0;conditions();$("conditions").showModal();refresh()};
  $("conditions").onclick=e=>{
    if(e.target!==$("conditions"))return;
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
  };
  function overview(){
    conditions();
    const now=Date.now(), w=weather(now);
    const upcoming=tides.filter(p=>p.t>now);
    for(const [i,label,time] of [[0,"upcoming","when"],[1,"following","after"]]){
      const event=upcoming[i];
      $(label).textContent=event?(i?"Then ":"Next ")+(event.high?"high":"low"):(i?"Then":"Next tide");
      $(time).textContent=event?clock.format(event.t):"—";
      if(event && iso.format(event.t)!==iso.format(now)){
        const day=document.createElement("small");
        day.textContent=iso.format(event.t)===dateAt(1)?"Tomorrow":date.format(event.t);
        $(time).append(day);
      }
    }
    $("sea").textContent=w.wave;
  }
  function selected(){
    const t=start+Number(slider.value)*H;
    const w=weather(t);
    $("hour").textContent=(t+H<=Date.now()?"Past · ":"")+clock.format(t)+" "+fmt({timeZoneName:"short"}).formatToParts(t).find(p=>p.type==="timeZoneName").value;
    slider.setAttribute("aria-valuetext",$("hour").textContent);
    $("waves").textContent=w.wave;
    $("period").textContent=w.period;
    $("speed").textContent=w.speed;
    $("gust").textContent=w.gust;
    const issued=grid && Date.now()-grid.issue<12*H;
    $("fresh").textContent="Off Sarasota · "+(issued?"NWS updated "+date.format(grid.issue)+", "+clock.format(grid.issue)+(Object.values(w).includes("—")?" · Gaps shown as —":""):(busy?"Loading NWS forecast…":"Forecast unavailable. Check NWS below."));
    if($("cursor"))$("cursor").setAttribute("transform","translate("+((t-start)/(end-start)*440)+" 0)");
  }
  function graph(){
    const nextEvent=tides.find(p=>p.t>Date.now());
    const events=tides.filter(p=>p.t>=start&&p.t<end);
    $("extremes").replaceChildren();
    $("plot").replaceChildren();
    if(!events.length){
      $("extremes").textContent=busy?"Loading tides…":"Tides unavailable. Check NOAA below.";
      return;
    }
    for(const pt of events){
      const el=document.createElement("span");
      el.textContent=pt.high?"High":"Low";
      if(pt===nextEvent){el.className="next-event";el.textContent=pt.high?"Next high":"Next low"}
      const time=document.createElement("strong"),value=document.createElement("small");
      time.textContent=clock.format(pt.t);
      value.textContent=pt.v.toFixed(1)+" ft";
      el.append(time,value);$("extremes").append(el);
    }
    const lo=Math.min(...tides.map(p=>p.v)),hi=Math.max(...tides.map(p=>p.v));
    const x=t=>440*(t-start)/(end-start), y=v=>97-79*(v-lo)/Math.max(.1,hi-lo);
    let path="";
    for(let i=1;i<tides.length;i++){
      const a=tides[i-1],b=tides[i];
      if(b.t<start||a.t>end)continue;
      const u=x(a.t),v=x(b.t),mid=(u+v)/2;
      if(!path)path="M"+u+" "+y(a.v);
      path+=" C"+mid+" "+y(a.v)+" "+mid+" "+y(b.v)+" "+v+" "+y(b.v);
    }
    const dots=events.map(p=>'<circle cx="'+x(p.t)+'" cy="'+y(p.v)+'" r="4.7" fill="#61f4d4" stroke="#093145" stroke-width="2"/>').join("");
    let labels="";
    for(let t=start;t<end;t+=H){
      const hour=Number(fmt({hour:"2-digit",hourCycle:"h23"}).format(t));
      if(hour%6===0)labels+='<text x="'+x(t)+'" y="132" fill="#c7dfe9" font-size="15" text-anchor="'+(hour?"middle":"start")+'">'+(hour===0?"12am":hour===6?"6am":hour===12?"12pm":"6pm")+'</text>';
    }
    $("plot").innerHTML='<svg viewBox="0 0 440 138" aria-hidden="true" style="overflow:hidden"><defs><linearGradient id="surface" x2="0" y2="1"><stop stop-color="#40e9d5" stop-opacity=".36"/><stop offset="1" stop-color="#36cdea" stop-opacity=".02"/></linearGradient></defs><path d="'+path+' V110 H0 Z" fill="url(#surface)"/><path d="'+path+'" fill="none" stroke="#5cebd5" stroke-width="2.5"/>'+dots+'<path d="M0 110H440" stroke="#ffffff52"/>'+labels+'<text x="440" y="132" fill="#c7dfe9" font-size="15" text-anchor="end">12am</text><g id="cursor"><path d="M0 3V110" stroke="white" stroke-width="2" stroke-dasharray="4 4"/><circle cy="4" r="4" fill="white"/></g></svg>';
  }
  function draw(){
    const now=Date.now();
    start=midnight(dateAt(dayIndex));end=midnight(dateAt(dayIndex+1));
    tabs.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===dayIndex)));
    tabs[2].textContent=fmt({weekday:"short",day:"numeric",month:"short"}).format(midnight(dateAt(2)));
    $("mdate").textContent=date.format(start);
    slider.max=(end-start)/H-1;
    slider.min=0;
    if(follow)slider.value=dayIndex?12:Math.max(0,Math.floor((now-start)/H));
    graph();selected();overview();
  }
  tabs.forEach((b,i)=>b.onclick=()=>{dayIndex=i;follow=true;draw()});
  slider.oninput=()=>{follow=false;selected()};
  const point=e=>{
    const r=$("plot").getBoundingClientRect();
    slider.value=Math.round((e.clientX-r.left)/r.width*((end-start)/H));
    slider.oninput();
  };
  $("plot").onpointerdown=e=>{$("plot").setPointerCapture(e.pointerId);point(e)};
  $("plot").onpointermove=e=>{if($("plot").hasPointerCapture(e.pointerId))point(e)};
  async function json(url){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),11000);
    try{
      const r=await fetch(url,{signal:ctrl.signal,credentials:"omit",referrerPolicy:"no-referrer"});
      if(!r.ok)throw Error("Source unavailable");
      return await r.json();
    }finally{clearTimeout(timer)}
  }
  function useTides(data){
    const list=data.predictions.map(p=>({t:Date.parse(p.t.replace(" ","T")+"Z"),v:Number(p.v),high:p.type==="H"})).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.v));
    if(list.length)tides=list;
  }
  function useGrid({properties:p}){
    const issue=Date.parse(p.updateTime);
    if(!Number.isFinite(issue)||issue< Date.now()-12*H||issue> Date.now()+H||grid?.issue>issue)return;
    grid={issue,air:samples(p.temperature,"wmoUnit:degC"),rain:samples(p.probabilityOfPrecipitation,"wmoUnit:percent"),wave:samples(p.waveHeight,"wmoUnit:m"),period:samples(p.wavePeriod,"nwsUnit:s"),
      wind:samples(p.windSpeed,"wmoUnit:km_h-1"),gust:samples(p.windGust,"wmoUnit:km_h-1"),direction:samples(p.windDirection,"wmoUnit:degree_(angle)")};
  }
  async function refresh(){
    if(busy)return;
    const key=iso.format(Date.now()),newDay=dayKey!==key;
    if(newDay){dayKey=key;dayIndex=0;follow=true}
    if(!newDay&&Date.now()-last<(grid&&tides.length?15:2)*60000){draw();return}
    last=Date.now();busy=true;
    draw();
    const params=new URLSearchParams({product:"predictions",application:"HS_Sarasota",begin_date:dateAt(-1).replaceAll("-",""),end_date:dateAt(4).replaceAll("-",""),datum:"MLLW",station:"8726083",time_zone:"gmt",units:"english",interval:"hilo",format:"json"});
    await Promise.allSettled([json(observationURL).then(useStation).then(conditions),json(tideURL+params).then(useTides).then(draw),json(gridURL).then(useGrid).then(draw)]);
    busy=false;draw();
  }
  card.onclick=()=>{refresh();modal.showModal()};
  modal.addEventListener("click",e=>{
    if(e.target!==modal)return;
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
  });
  card.hidden=false;refresh();
  setInterval(()=>{if(!document.hidden)refresh()},60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
})();
