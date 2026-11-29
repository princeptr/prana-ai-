const $=id=>document.getElementById(id);
let currentAir=null, currentCity={name:"Indore",country:"India",latitude:22.7196,longitude:75.8577};
let toastTimer;
function toast(message){const t=$("toast");t.textContent=message;t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),2600)}
function fmt(v,d=1){return v==null?"—":Number(v).toFixed(d)}
function setBand(aqi){if(aqi==null)return {label:"Unavailable",tone:"muted"};if(aqi<=20)return{label:"Good",tone:"good"};if(aqi<=40)return{label:"Fair",tone:"fair"};if(aqi<=60)return{label:"Moderate",tone:"moderate"};if(aqi<=80)return{label:"Poor",tone:"poor"};if(aqi<=100)return{label:"Very poor",tone:"very-poor"};return{label:"Extremely poor",tone:"extreme"}}
async function loadAir(lat=currentCity.latitude,lon=currentCity.longitude){
  $("refreshBtn").textContent="Loading…";
  try{
    const r=await fetch(`/api/air-quality?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not load data");
    currentAir=d;renderAir();renderForecast();toast("Air-quality data updated");
  }catch(e){currentAir=null;$("aqiAdvice").textContent=e.message;$("dataStatus").textContent="Unavailable";$("dataSource").textContent="Live data could not be retrieved. No values have been fabricated.";toast("Live data unavailable — try again later")}
  finally{$("refreshBtn").textContent="↻ Refresh data"}
}
function renderAir(){
  const c=currentAir.current,aqi=c.europeanAqi??c.usAqi,b=setBand(aqi);
  $("aqiValue").textContent=aqi==null?"—":Math.round(aqi);
  $("aqiBand").textContent=b.label;$("aqiBand").className=`band ${b.tone}`;
  $("aqiAdvice").textContent=aqi==null?"No current AQI reading was returned.":(aqi<=20?"Air quality is good. Continue normal activities and monitor changes.":aqi<=40?"Most people can continue usual activities.":aqi<=60?"Sensitive people should reduce prolonged, strenuous outdoor activity.":aqi<=80?"Reduce prolonged outdoor exertion, especially if sensitive.":"Avoid outdoor exertion and follow local public-health guidance.");
  $("pm25Value").innerHTML=`${fmt(c.pm25)} <small>µg/m³</small>`;$("pm10Value").innerHTML=`${fmt(c.pm10)} <small>µg/m³</small>`;
  $("pm25Bar").style.width=`${Math.min(100,(c.pm25||0)/75*100)}%`;$("pm10Bar").style.width=`${Math.min(100,(c.pm10||0)/150*100)}%`;
  $("locationLabel").textContent=`${currentCity.name} · ${currentCity.country}`;
  $("updatedAt").textContent=c.time?`Reading: ${new Date(c.time).toLocaleString([], {dateStyle:"short",timeStyle:"short"})}`:"Time unavailable";
  $("dataStatus").textContent=aqi==null?"Partial data":"Live response";
  $("dataSource").textContent=`${currentAir.source} · Retrieved ${new Date(currentAir.retrievedAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
}
function renderForecast(){
  const h=currentAir?.hourly;if(!h||!h.time.length){$("forecastChart").innerHTML='<div class="empty-state">Hourly forecast is unavailable for this location.</div>';return}
  const vals=h.europeanAqi.some(v=>v!=null)?h.europeanAqi:h.usAqi;
  const items=h.time.map((time,i)=>({time,value:vals[i]})).filter(x=>x.value!=null).slice(0,12);
  if(!items.length){$("forecastChart").innerHTML='<div class="empty-state">No hourly AQI forecast was returned.</div>';return}
  const max=Math.max(20,...items.map(x=>x.value));
  $("forecastCaption").textContent=`${items.length} available forecast points · model estimates`;
  $("forecastChart").innerHTML=items.map(x=>`<div class="chart-col" title="${new Date(x.time).toLocaleString()}: ${Math.round(x.value)}"><b>${Math.round(x.value)}</b><div class="chart-bar" style="height:${Math.max(4,x.value/max*105)}px"></div><small>${new Date(x.time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</small></div>`).join("");
}
async function findCity(){
  const name=$("cityInput").value.trim();if(name.length<2){toast("Enter a city name");return}
  $("searchBtn").disabled=true;$("searchBtn").textContent="Searching…";
  try{const r=await fetch(`/api/geocode?name=${encodeURIComponent(name)}`),d=await r.json();if(!r.ok)throw new Error(d.error);if(!d.results?.length)throw new Error("No matching city found");
    const x=d.results[0];currentCity={name:x.name,country:x.country||x.admin1||"Selected location",latitude:x.latitude,longitude:x.longitude};await loadAir();
  }catch(e){toast(e.message||"City search failed")}finally{$("searchBtn").disabled=false;$("searchBtn").innerHTML='Explore city <span>→</span>'}
}
async function getAdvice(question=""){
  const c=currentAir?.current||{};
  const body={aqi:c.europeanAqi??c.usAqi??null,pm25:c.pm25??null,pm10:c.pm10??null,city:currentCity.name,household:$("household").value,travel:$("travel").value,priority:$("priority").value,question};
  const r=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok)throw new Error(d.error||"Assistant unavailable");return d;
}
function showPlan(d){
  $("planHeadline").textContent=d.headline;$("planSummary").textContent=d.summary;
  $("planActions").innerHTML=(d.actions||[]).map(a=>`<div class="action-item"><span class="action-check">✓</span><span>${escapeHtml(a)}</span></div>`).join("");
  $("planWhy").textContent=d.why||"";$("planMode").textContent=`Response mode: ${d.mode||"Safety guidance"} · ${d.caveat||""}`;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function generatePlan(){ $("planBtn").disabled=true;$("planBtn").textContent="Building your plan…";try{showPlan(await getAdvice("Create my personalized daily air-quality action plan."))}catch(e){toast(e.message)}finally{$("planBtn").disabled=false;$("planBtn").innerHTML='Generate my plan <span>→</span>'}}
function calcImpact(){
  const people=+$("peopleRange").value,km=+$("distanceRange").value,days=+$("daysRange").value;
  $("peopleOut").textContent=`${people} people`;$("distanceOut").textContent=`${km} km`;$("daysOut").textContent=`${days} days`;
  const avoided=Math.max(0,(people-1)*km*2*days*.17);
  $("co2Value").innerHTML=`${avoided.toFixed(1)}<small>kg CO₂ / week</small>`;
  $("impactText").textContent=`If ${people} commuters share one car rather than each driving separately for this commute, the scenario estimates fewer vehicle-kilometres.`;
  $("equation").textContent=`(${people} − 1) × ${km} km × 2 trips × ${days} days × 0.17 kg/km = ${avoided.toFixed(1)} kg CO₂`;
}
const missionPoints={carpool:20,idle:10,energy:10,indoor:15};
function initMissions(){
  let done={};try{done=JSON.parse(localStorage.getItem("prana-missions")||"{}")}catch{}
  document.querySelectorAll("[data-mission]").forEach(btn=>{const id=btn.dataset.mission;btn.classList.toggle("done",!!done[id]);btn.setAttribute("aria-pressed",String(!!done[id]));btn.addEventListener("click",()=>{done[id]=!done[id];localStorage.setItem("prana-missions",JSON.stringify(done));renderMissions(done)})});
  renderMissions(done);
}
function renderMissions(done){let score=0;document.querySelectorAll("[data-mission]").forEach(btn=>{const id=btn.dataset.mission,yes=!!done[id];btn.classList.toggle("done",yes);btn.setAttribute("aria-pressed",String(yes));if(yes)score+=missionPoints[id]});$("missionScore").innerHTML=`${score} <small>PTS</small>`}
$("resetMissions").addEventListener("click",()=>{localStorage.removeItem("prana-missions");renderMissions({});toast("Demo score reset")});
$("missionGrid").addEventListener("click",e=>{const btn=e.target.closest("[data-mission]");if(btn)toast(btn.classList.contains("done")?"Mission marked complete":"Mission unchecked")});
$("searchBtn").addEventListener("click",findCity);$("cityInput").addEventListener("keydown",e=>{if(e.key==="Enter")findCity()});
$("refreshBtn").addEventListener("click",()=>loadAir());$("planBtn").addEventListener("click",generatePlan);
["peopleRange","distanceRange","daysRange"].forEach(id=>$(id).addEventListener("input",calcImpact));
$("chatForm").addEventListener("submit",async e=>{
  e.preventDefault();const input=$("chatInput"),question=input.value.trim();if(!question)return;
  addChat(question,"user");input.value="";const wait=addChat("Thinking through your question…","bot");
  try{const d=await getAdvice(question);wait.textContent=`${d.headline}. ${d.summary} ${(d.actions||[]).slice(0,3).join(" ")}`;wait.dataset.mode=d.mode||"Guidance"}
  catch(err){wait.textContent=err.message}
});
function addChat(text,role){const el=document.createElement("div");el.className=`chat-bubble ${role}`;el.textContent=text;$("chatMessages").appendChild(el);$("chatMessages").scrollTop=$("chatMessages").scrollHeight;return el}
calcImpact();initMissions();loadAir();
