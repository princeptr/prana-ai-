import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");
const PORT = Number(process.env.PORT || 3000);
const MIME = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml" };

function sendJson(res, status, data) {
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(JSON.stringify(data));
}
function num(v) { return v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null; }
async function fetchJson(url, options={}) {
  const r = await fetch(url, {headers:{"Accept":"application/json", ...(options.headers||{})}, signal:AbortSignal.timeout(12000), ...options});
  if (!r.ok) throw new Error(`Upstream service returned ${r.status}`);
  return r.json();
}
async function airQuality(lat, lon) {
  const q = new URLSearchParams({latitude:String(lat),longitude:String(lon),current:"european_aqi,us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone",hourly:"european_aqi,us_aqi,pm2_5,pm10",forecast_days:"2",timezone:"auto"});
  const d = await fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}`);
  const c=d.current||{}, h=d.hourly||{};
  return {location:{latitude:d.latitude,longitude:d.longitude,timezone:d.timezone},current:{time:c.time||null,europeanAqi:num(c.european_aqi),usAqi:num(c.us_aqi),pm25:num(c.pm2_5),pm10:num(c.pm10),no2:num(c.nitrogen_dioxide),ozone:num(c.ozone)},hourly:{time:h.time||[],europeanAqi:h.european_aqi||[],usAqi:h.us_aqi||[],pm25:h.pm2_5||[],pm10:h.pm10||[]},source:"Open-Meteo Air Quality API",retrievedAt:new Date().toISOString()};
}
function band(aqi) {
  if(aqi==null)return {label:"Unavailable",tone:"muted",advice:"No live AQI reading is available. Check your local authority before making exposure decisions."};
  if(aqi<=20)return {label:"Good",tone:"good",advice:"Air quality is good. Continue normal activities and stay aware of changing conditions."};
  if(aqi<=40)return {label:"Fair",tone:"fair",advice:"Most people can continue usual activities."};
  if(aqi<=60)return {label:"Moderate",tone:"moderate",advice:"Sensitive people should consider reducing prolonged, strenuous outdoor activity."};
  if(aqi<=80)return {label:"Poor",tone:"poor",advice:"Reduce prolonged outdoor exertion, especially if you are sensitive to pollution."};
  if(aqi<=100)return {label:"Very poor",tone:"very-poor",advice:"Avoid strenuous outdoor activity; sensitive groups should limit outdoor exposure."};
  return {label:"Extremely poor",tone:"extreme",advice:"Avoid outdoor exertion and follow local public-health guidance."};
}
function fallback(body) {
  const aqi=num(body.aqi), pm25=num(body.pm25), b=band(aqi);
  const sensitive=/child|elder|asthma|respiratory|outdoor worker/i.test(String(body.household||""));
  const actions=[];
  if(aqi==null) actions.push("Live readings are unavailable. Check your local pollution authority before deciding on outdoor exposure.");
  else if(aqi>60) actions.push("Move exercise indoors and avoid strenuous outdoor activity while pollution is elevated.");
  else actions.push("Re-check conditions before longer outdoor exertion; choose lighter activity if you feel well.");
  if(sensitive) actions.push("Use extra caution, keep prescribed medicines available, and follow the existing care plan from your clinician.");
  if(pm25!=null && pm25>15) actions.push("Reduce indoor particle sources: avoid smoking, incense, candles and high-smoke cooking; consider a correctly sized HEPA purifier.");
  actions.push("Close windows during nearby pollution peaks and ventilate when outdoor air is cleaner.");
  actions.push("Consider public transport or carpooling when practical. Do not walk or cycle beside heavy traffic solely to reduce emissions.");
  return {headline:b.label==="Unavailable"?"Let's make a cautious plan":`Air conditions: ${b.label}`,summary:b.advice,actions,why:"These steps can reduce time spent breathing polluted air and avoid adding indoor particle sources. Results depend on local conditions and available alternatives.",caveat:"General information, not medical advice. AQI scales vary by country. If you have severe or worsening symptoms, seek medical care.",mode:"Built-in safety guidance"};
}
async function aiAdvice(body) {
  if(!process.env.GEMINI_API_KEY) return null;
  const model=process.env.GEMINI_MODEL||"gemini-2.5-flash";
  const prompt=`You are PRANA AI, a safety-first urban air quality assistant. Use only supplied readings and user context. Never invent current or forecast data, never diagnose, distinguish estimates from measurements, and mention uncertainty. Return JSON keys headline, summary, actions (4-6 strings), why, caveat. User context: ${JSON.stringify(body)}`;
  const url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const d=await fetchJson(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json",temperature:0.25}})});
  const raw=d.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";
  const parsed=JSON.parse(raw);
  if(typeof parsed.headline!=="string"||!Array.isArray(parsed.actions)) throw new Error("Unexpected AI response");
  return {...parsed,mode:"Gemini AI"};
}
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,`http://${req.headers.host||"localhost"}`);
  if(req.method==="GET"&&u.pathname==="/api/health")return sendJson(res,200,{ok:true,app:"PRANA AI",version:"1.0.0"});
  if(req.method==="GET"&&u.pathname==="/api/geocode"){
    const name=(u.searchParams.get("name")||"").trim();
    if(name.length<2||name.length>100)return sendJson(res,400,{error:"Enter a city name between 2 and 100 characters."});
    try{const q=new URLSearchParams({name,count:"5",language:"en",format:"json"});const d=await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${q}`);return sendJson(res,200,{results:(d.results||[]).map(x=>({name:x.name,admin1:x.admin1||"",country:x.country||"",latitude:x.latitude,longitude:x.longitude,timezone:x.timezone||""}))});}
    catch{return sendJson(res,502,{error:"City search is temporarily unavailable."});}
  }
  if(req.method==="GET"&&u.pathname==="/api/air-quality"){
    const lat=num(u.searchParams.get("lat")),lon=num(u.searchParams.get("lon"));
    if(lat==null||lon==null||lat < -90||lat > 90||lon < -180||lon > 180)return sendJson(res,400,{error:"Provide valid latitude and longitude."});
    try{return sendJson(res,200,await airQuality(lat,lon));}catch(e){return sendJson(res,502,{error:"Could not retrieve air-quality data. Please try again later.",detail:e.message});}
  }
  if(req.method==="POST"&&u.pathname==="/api/assistant"){
    let raw="";req.on("data",c=>{raw+=c;if(raw.length>16000)req.destroy();});
    req.on("end",async()=>{try{const body=JSON.parse(raw||"{}");let answer=null;try{answer=await aiAdvice(body);}catch{}return sendJson(res,200,answer||fallback(body));}catch{return sendJson(res,400,{error:"Please send a valid JSON request."});}});
    return;
  }
  if(req.method!=="GET")return sendJson(res,404,{error:"Not found"});
  const requested=u.pathname==="/"?"/index.html":u.pathname;
  const clean=normalize(requested).replace(/^([.][.][/\\\\])+/, "").replace(/^[/\\\\]+/,"");
  const path=join(PUBLIC,clean);
  if(!path.startsWith(PUBLIC))return sendJson(res,403,{error:"Forbidden"});
  try{const body=await readFile(path);res.writeHead(200,{"Content-Type":MIME[extname(path)]||"application/octet-stream","X-Content-Type-Options":"nosniff"});res.end(body);}
  catch{return sendJson(res,404,{error:"Page not found"});}
});
server.listen(PORT,()=>console.log(`PRANA AI running at http://localhost:${PORT}`));
