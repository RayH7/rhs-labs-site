"use strict";
const $=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem("rylto."+k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem("rylto."+k,JSON.stringify(v))}catch{}}};

/* ---------- اللغات ---------- */
const LOCALE={ar:"ar-SA",en:"en-US",fr:"fr-FR",es:"es-ES",de:"de-DE",tr:"tr-TR",ja:"ja-JP",ko:"ko-KR",zh:"zh-CN",it:"it-IT",ru:"ru-RU",pt:"pt-BR",hi:"hi-IN",ur:"ur-PK",fa:"fa-IR",id:"id-ID"};
const OCR={en:"eng",ja:"jpn",fr:"fra",es:"spa",de:"deu",it:"ita",ko:"kor",zh:"chi_sim",ru:"rus",pt:"por"};

/* ---------- الصوت ---------- */
const canSpeak=()=>typeof speechSynthesis!=="undefined"&&typeof SpeechSynthesisUtterance!=="undefined";
let voices=[];
function loadVoices(){if(canSpeak())voices=speechSynthesis.getVoices()||[]}
if(canSpeak()){loadVoices();speechSynthesis.addEventListener?.("voiceschanged",loadVoices);speechSynthesis.onvoiceschanged=loadVoices}
function pickVoice(lang){
  if(!voices.length)loadVoices();
  const mine=voices.filter(v=>(v.lang||"").toLowerCase().replace("_","-").split("-")[0]===lang);
  if(!mine.length)return null;
  if(lang==="ar")return mine.find(v=>/sa/i.test(v.lang))||mine.find(v=>/maged|majed|tarik|hamed/i.test(v.name))||mine.find(v=>v.localService)||mine[0];
  return mine.find(v=>v.localService&&/enhanced|premium|natural/i.test(v.name))||mine.find(v=>v.localService)||mine[0];
}
function stopVoice(){if(canSpeak())speechSynthesis.cancel()}
function speak(text,lang,onFail){
  if(!text)return;
  if(!canSpeak()){onFail?.("جهازك ما يدعم النطق.");return}
  stopVoice();
  const u=new SpeechSynthesisUtterance(text.slice(0,900));
  const v=pickVoice(lang);
  if(v)u.voice=v;
  u.lang=v?v.lang:(LOCALE[lang]||lang);
  u.rate=.95;u.pitch=1;u.volume=1;
  u.onerror=e=>{if(e.error!=="interrupted"&&e.error!=="canceled")onFail?.("ما طلع الصوت. ارفع الصوت وتأكد إن الجوال مو على الصامت.")};
  speechSynthesis.resume?.();
  // سفاري يحتاج لحظة بعد الإلغاء
  setTimeout(()=>{speechSynthesis.speak(u);setTimeout(()=>speechSynthesis.resume?.(),250)},60);
}

/* ---------- الترجمة ---------- */
const SAUDI=[
  [/\bماذا\b/g,"وش"],[/\bلماذا\b/g,"ليش"],[/\bالآن\b/g,"الحين"],[/\bأين\b/g,"وين"],[/\bهكذا\b/g,"كذا"],
  [/\bأريد\b/g,"أبي"],[/\bنريد\b/g,"نبي"],[/\bتريد\b/g,"تبي"],[/\bيريد\b/g,"يبي"],[/\bهيا\b/g,"يلا"],
  [/\bكيف حالك\b/g,"كيفك"],[/\bحسنًا\b/g,"طيب"],[/\bحسنا\b/g,"طيب"],[/\bلا بأس\b/g,"عادي"],[/\bجدًا\b/g,"مرة"],
  [/\bدلوقتي\b/g,"الحين"],[/\bازاي\b/g,"كيف"],[/\bفين\b/g,"وين"],[/\bعايز\b/g,"أبي"],[/\bعايزة\b/g,"أبي"],[/\bمش\b/g,"مو"],
  [/\bكده\b/g,"كذا"],[/\bأوي\b/g,"مرة"],[/\bلأ\b/g,"لا"],[/\bكام\b/g,"كم"],[/\bعلشان\b/g,"عشان"],[/\bإيه\?/g,"وش؟"],[/\bإيه؟/g,"وش؟"],[/\bده\b/g,"هذا"],[/\bدي\b/g,"هذي"]
];
// \b ما يشتغل مع العربي، فنبني حدود يدوية
const AR="\\u0621-\\u064A\\u0660-\\u0669\\u066E-\\u06D3";
const SAUDI_RX=SAUDI.map(([rx,to])=>[new RegExp("(^|[^"+AR+"])("+rx.source.replace(/\\b/g,"")+")(?=$|[^"+AR+"])","g"),to]);
function saudize(s){
  if(!store.get("saudi",true))return s;
  for(const [rx,to] of SAUDI_RX)s=s.replace(rx,(m,a)=>a+to);
  return s;
}
const cache=new Map();
async function onlineTranslate(text,from,to){
  const key=from+">"+to+":"+text;
  if(cache.has(key))return cache.get(key);
  let out="";
  try{
    const r=await fetch("https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl="+(from||"auto")+"&tl="+to+"&q="+encodeURIComponent(text));
    if(r.ok){const j=await r.json();out=(j[0]||[]).map(x=>x[0]||"").join("").trim()}
  }catch{}
  if(!out){
    try{
      const r=await fetch("https://api.mymemory.translated.net/get?q="+encodeURIComponent(text.slice(0,480))+"&langpair="+(from&&from!=="auto"?from:"en")+"|"+to);
      const j=await r.json();out=(j.responseData?.translatedText||"").trim();
      if(/MYMEMORY WARNING|INVALID/i.test(out))out="";
    }catch{}
  }
  if(!out&&"Translator" in window&&from&&from!=="auto"){
    try{const t=await Translator.create({sourceLanguage:from,targetLanguage:to});out=await t.translate(text);t.destroy?.()}catch{}
  }
  if(!out)throw Error("offline");
  if(to==="ar")out=saudize(out);
  if(cache.size>300)cache.clear();
  cache.set(key,out);
  return out;
}

/* ---------- التعرّف على الكلام ---------- */
const Rec=window.SpeechRecognition||window.webkitSpeechRecognition;
function makeRec(lang,continuous){
  if(!Rec)return null;
  const r=new Rec();r.lang=LOCALE[lang]||lang;r.continuous=continuous;r.interimResults=true;r.maxAlternatives=1;return r;
}

/* ---------- التبويبات ---------- */
const tabs=[...document.querySelectorAll("nav button")];
tabs.forEach(el=>el.onclick=()=>{
  stopVoice();$("video").pause();stopListen();stopCam();
  tabs.forEach(b=>{const on=b===el;b.setAttribute("aria-pressed",String(on));$(b.dataset.page).hidden=!on});
});

/* ---------- عرض كبير ---------- */
function showBig(text){$("fullText").textContent=text;$("full").hidden=false;try{$("full").requestFullscreen?.()}catch{}}
$("fullClose").onclick=()=>{$("full").hidden=true;try{document.fullscreenElement&&document.exitFullscreen()}catch{}};

/* =========================================================
   السوني: اسمع اللعبة + صوّر الشاشة
   ========================================================= */
let listening=false,rec=null,lines=[],bigLive=false,lastSaid="";
const gameLang=()=>$("gameLang").value;
$("gameLang").value=store.get("gameLang","en");
$("gameLang").onchange=()=>{store.set("gameLang",gameLang());if(listening){stopListen();startListen()};ocrWorker=null};
$("dub").checked=store.get("dub",false);$("dub").onchange=()=>store.set("dub",$("dub").checked);
function pushLine(ar,src){
  lines.push(ar);lines=lines.slice(-3);
  $("live").textContent=lines.join("\n");
  $("heard").textContent=src||"";
  if(bigLive)$("fullText").textContent=ar;
  if($("dub").checked&&ar!==lastSaid){lastSaid=ar;speak(ar,"ar")}
}
function playNote(s){$("playNote").textContent=s}
let pending=Promise.resolve();
function translateLine(text){
  pending=pending.then(async()=>{
    try{pushLine(await onlineTranslate(text,gameLang(),"ar"),text)}
    catch{playNote("نحتاج نت عشان نترجم الكلام الحر.")}
  });
}
function startListen(){
  rec=makeRec(gameLang(),true);
  if(!rec){playNote("متصفحك ما يدعم سماع الكلام. على الآيفون استخدم سفاري، وعلى أندرويد كروم.");return}
  listening=true;$("listen").textContent="وقّف السماع";
  playNote("نسمع اللعبة… خل الجوال قريب من السماعة.");
  rec.onresult=e=>{
    for(let i=e.resultIndex;i<e.results.length;i++){
      const r=e.results[i],t=r[0].transcript.trim();
      if(!t)continue;
      if(r.isFinal)translateLine(t);else $("heard").textContent=t;
    }
  };
  rec.onerror=e=>{
    if(e.error==="not-allowed"||e.error==="service-not-allowed"){stopListen();playNote("اسمح للمايك من إعدادات المتصفح وجرّب مرة ثانية.")}
  };
  rec.onend=()=>{if(listening){try{rec.start()}catch{setTimeout(()=>listening&&startListen(),600)}}};
  try{rec.start()}catch{}
}
function stopListen(){
  if(!listening)return;
  listening=false;$("listen").textContent="اسمع اللعبة";
  try{rec&&rec.stop()}catch{}
  playNote("وقّفنا السماع.");
}
$("listen").onclick=()=>listening?stopListen():startListen();
$("bigView").onclick=()=>{bigLive=true;showBig(lines[lines.length-1]||"بانتظار الكلام…")};
$("fullClose").addEventListener("click",()=>{bigLive=false});

/* --- قراءة النص من الصورة --- */
let ocrWorker=null,ocrLang="";
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=no;document.head.append(s)})}
async function getOcr(){
  const lang=OCR[gameLang()]||"eng";
  if(ocrWorker&&ocrLang===lang)return ocrWorker;
  if(!window.Tesseract){playNote("نجهّز قارئ النص أول مرة…");await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js")}
  try{await ocrWorker?.terminate()}catch{}
  playNote("نحمّل قارئ "+$("gameLang").selectedOptions[0].textContent+"…");
  ocrWorker=await Tesseract.createWorker(lang);ocrLang=lang;
  return ocrWorker;
}
function prep(src,w,h){
  const scale=Math.min(1,1800/Math.max(w,h))*(Math.max(w,h)<900?2:1);
  const c=document.createElement("canvas");c.width=Math.round(w*scale);c.height=Math.round(h*scale);
  const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(src,0,0,c.width,c.height);
  const d=g.getImageData(0,0,c.width,c.height),p=d.data;
  for(let i=0;i<p.length;i+=4){let y=.3*p[i]+.59*p[i+1]+.11*p[i+2];y=Math.max(0,Math.min(255,(y-128)*1.6+128));p[i]=p[i+1]=p[i+2]=y}
  g.putImageData(d,0,0);return c;
}
let busy=false,lastText="";
async function readImage(canvas){
  if(busy)return;busy=true;
  try{
    const w=await getOcr();
    playNote("نقرأ الشاشة…");
    const {data}=await w.recognize(canvas);
    const keep=(data.lines||[]).filter(l=>l.confidence>55).map(l=>l.text.replace(/\s+/g," ").trim()).filter(t=>t.length>2&&/\p{L}{2}/u.test(t));
    const text=keep.join("\n").slice(0,1500);
    if(!text){playNote("ما لقينا كلام واضح. قرّب الجوال وخل الشاشة مستقيمة.");return}
    if(text===lastText){playNote("نفس الكلام.");return}
    lastText=text;
    playNote("نترجم…");
    const ar=await onlineTranslate(text,gameLang(),"ar");
    lines=[];pushLine(ar,text);
    playNote("ترجمنا "+keep.length+" سطر.");
  }catch(e){playNote(e&&e.message==="offline"?"نحتاج نت عشان نترجم.":"ما قدرنا نقرأ الصورة. جرّب صورة أوضح.")}
  finally{busy=false}
}
$("shot").onchange=async()=>{
  const f=$("shot").files[0];if(!f)return;
  try{const img=await createImageBitmap(f);await readImage(prep(img,img.width,img.height))}
  catch{const url=URL.createObjectURL(f),im=new Image();im.onload=async()=>{await readImage(prep(im,im.naturalWidth,im.naturalHeight));URL.revokeObjectURL(url)};im.src=url}
  $("shot").value="";
};
let stream=null,autoTimer=0;
async function startCam(){
  if(!navigator.mediaDevices?.getUserMedia){$("shot").click();return}
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
    $("cam").srcObject=stream;await $("cam").play();$("camBox").hidden=false;$("shoot").textContent="اختر صورة";
    playNote("وجّه الكاميرا على الشاشة واضغط «ترجم اللي بالشاشة».");
  }catch{$("shot").click()}
}
function stopCam(){
  clearInterval(autoTimer);$("autoGrab").checked=false;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
  $("camBox").hidden=true;$("shoot").textContent="صوّر الشاشة";
}
$("shoot").onclick=()=>stream?$("shot").click():startCam();
$("camOff").onclick=stopCam;
function grab(){const v=$("cam");if(!v.videoWidth)return;readImage(prep(v,v.videoWidth,v.videoHeight))}
$("grab").onclick=()=>{lastText="";grab()};
$("autoGrab").onchange=()=>{clearInterval(autoTimer);if($("autoGrab").checked)autoTimer=setInterval(grab,5000)};

/* =========================================================
   المحادثة
   ========================================================= */
const dictionary=[
["وين المحطة؟","Where is the station?","Où est la gare ?","¿Dónde está la estación?","Wo ist der Bahnhof?","İstasyon nerede?","駅はどこですか？"],
["كم السعر؟","How much is it?","Ça coûte combien ?","¿Cuánto cuesta?","Wie viel kostet das?","Ne kadar?","いくらですか？"],
["ممكن تعيد؟","Could you repeat that?","Vous pouvez répéter ?","¿Puedes repetirlo?","Kannst du das wiederholen?","Tekrar eder misin?","もう一度言ってくれますか？"],
["احتاج مساعدة","I need help","J’ai besoin d’aide","Necesito ayuda","Ich brauche Hilfe","Yardıma ihtiyacım var","助けてください"],
["استنوني","Wait for me","Attendez-moi","Esperadme","Wartet auf mich","Beni bekleyin","待ってください"],
["غطّني","Cover me","Couvre-moi","Cúbreme","Gib mir Deckung","Beni koru","援護して"],
["نلعب مرّة ثانية؟","One more round?","Encore une partie ?","¿Otra partida?","Noch eine Runde?","Bir tur daha mı?","もう一回やる？"],
["العدو وراك","Enemy behind you","Ennemi derrière toi","Enemigo detrás de ti","Gegner hinter dir","Düşman arkanda","後ろに敵！"],
["أحتاج ذخيرة","I need ammo","J’ai besoin de munitions","Necesito munición","Ich brauche Munition","Mermiye ihtiyacım var","弾薬が欲しい"],
["خلنا نروح يمين","Let’s go right","Allons à droite","Vamos a la derecha","Lass uns rechts gehen","Sağa gidelim","右に行こう"],
["لعب حلو!","Good game!","Bien joué !","¡Buena partida!","Gutes Spiel!","İyi oyun!","ナイスゲーム！"],
["يعطيك العافية","Thanks, I appreciate it","Merci beaucoup","Muchas gracias","Vielen Dank","Çok teşekkürler","ありがとうございます"]
];
const dictLangs=["ar","en","fr","es","de","tr","ja"];
let reverse=false,generation=0,talkRec=null;
const other=()=>$("language").value;
const pair=()=>reverse?[other(),"ar"]:["ar",other()];
const norm=s=>s.toLowerCase().normalize("NFC").replace(/[؟?!.،,。！\u064b-\u0652]/gu,"").replace(/[أإآ]/g,"ا").trim();
function note(s){$("note").textContent=s}
function result(s=""){
  $("result").textContent=s;
  $("read").disabled=!s;$("copy").disabled=!s;$("show").disabled=!s;
}
function reset(){generation++;stopVoice();result()}
function refresh(){
  reset();
  const [a,b]=pair(),name=$("language").selectedOptions[0].textContent;
  $("swap").textContent=(reverse?"من "+name+" إلى العربي":"من العربي إلى "+name)+" ⇄";
  $("examples").textContent="";
  const ia=dictLangs.indexOf(a),ib=dictLangs.indexOf(b);
  for(const row of dictionary){
    const button=document.createElement("button");
    button.textContent=ia>=0?row[ia]:row[0];button.dir="auto";
    button.onclick=()=>{$("phrase").value=button.textContent;go()};
    $("examples").append(button);
  }
  note("العبارات الجاهزة تشتغل بدون نت. اكتب أي شي ثاني ونترجمه لك.");
}
async function go(){
  reset();
  const n=generation,[a,b]=pair(),input=$("phrase").value.trim();
  if(!input){$("phrase").focus();return}
  const ia=dictLangs.indexOf(a),ib=dictLangs.indexOf(b);
  const hit=ia>=0&&ib>=0&&dictionary.find(row=>norm(row[ia])===norm(input));
  let out="";
  if(hit)out=hit[ib];
  else{
    note("نترجم…");
    try{out=await onlineTranslate(input,a,b)}catch{if(n===generation)note("ما فيه نت. اختر من العبارات الجاهزة.");return}
  }
  if(n!==generation)return;
  result(out);note("");addHist(input,out,b);
  if(store.get("autoSpeak",true))speak(out,b,note);
}
$("translate").onclick=go;
$("phrase").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();go()}});
$("swap").onclick=()=>{const prev=$("result").textContent;reverse=!reverse;refresh();if(prev)$("phrase").value=prev};
$("language").value=store.get("talkLang","en");
$("language").onchange=()=>{store.set("talkLang",other());$("phrase").value="";refresh()};
$("read").onclick=()=>speak($("result").textContent,pair()[1],note);
$("show").onclick=()=>showBig($("result").textContent);
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("result").textContent);note("نسخناها.")}catch{note("اضغط مطوّل على النص عشان تنسخه.")}};
$("mic").onclick=()=>{
  if(talkRec){try{talkRec.stop()}catch{}return}
  const lang=pair()[0];
  talkRec=makeRec(lang,false);
  if(!talkRec){note("متصفحك ما يدعم الكلام. على الآيفون استخدم سفاري.");return}
  stopVoice();$("mic").textContent="أسمعك…";$("mic").classList.add("on");
  talkRec.onresult=e=>{let t="";for(const r of e.results)t+=r[0].transcript;$("phrase").value=t};
  talkRec.onerror=e=>{if(e.error==="not-allowed")note("اسمح للمايك من إعدادات المتصفح.")};
  talkRec.onend=()=>{talkRec=null;$("mic").textContent="تكلّم";$("mic").classList.remove("on");if($("phrase").value.trim())go()};
  try{talkRec.start()}catch{talkRec=null}
};
function drawHist(){
  const list=store.get("hist",[]);$("hist").textContent="";
  for(const h of list){
    const li=document.createElement("li");li.dir="auto";
    li.textContent=h.from+"  ←  "+h.to;
    li.onclick=()=>{result(h.to);speak(h.to,h.lang,note)};
    $("hist").append(li);
  }
  $("histBox").hidden=!list.length;
}
function addHist(from,to,lang){
  const list=store.get("hist",[]).filter(h=>h.from!==from);
  list.unshift({from,to,lang});store.set("hist",list.slice(0,20));drawHist();
}
$("clearHist").onclick=()=>{store.set("hist",[]);drawHist()};

/* =========================================================
   السينما
   ========================================================= */
let videoUrl="",cues=[],shift=0;
const video=$("video");
function seconds(t){return t.replace(",",".").split(":").map(Number).reduce((a,b)=>60*a+b,0)}
function stamp(s){s=Math.max(0,s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=(s%60).toFixed(3).replace(".",",");return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+x.padStart(6,"0")}
function parseSubs(raw){
  const list=[];
  for(const block of raw.replace(/\r/g,"").trim().split(/\n\s*\n/)){
    const rows=block.split("\n"),i=rows.findIndex(x=>x.includes("-->"));
    if(i<0)continue;
    const m=rows[i].match(/((?:\d+:)?\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[,.]\d{1,3})/);
    if(!m)continue;
    const from=seconds(m[1]),to=seconds(m[2]),text=rows.slice(i+1).join("\n").replace(/<[^>]*>/g,"").trim().slice(0,550);
    if(text&&to>from)list.push({from,to,text});
  }
  return list.sort((a,b)=>a.from-b.from);
}
function show(){
  let t=video.currentTime-shift,lo=0,hi=cues.length;
  while(lo<hi){const mid=(hi+lo)>>1;if(cues[mid].from<=t)lo=mid+1;else hi=mid}
  const c=cues[lo-1],text=c&&t<c.to?c.text:"";
  if($("cue").textContent!==text)$("cue").textContent=text;
  $("time").textContent=shift.toFixed(2)+" s";
}
$("film").onchange=()=>{
  const f=$("film").files[0];if(!f)return;
  if(videoUrl)URL.revokeObjectURL(videoUrl);
  videoUrl=URL.createObjectURL(f);video.src=videoUrl;show();
};
video.ontimeupdate=video.onseeked=show;
video.onerror=()=>{$("filmStatus").textContent="ما قدرنا نشغّل المقطع. جرّب صيغة MP4."};
async function arabizeCues(){
  const st=$("filmStatus"),batch=25;
  for(let i=0;i<cues.length;i+=batch){
    const part=cues.slice(i,i+batch);
    st.textContent="نترجم الترجمة للعربي… "+Math.round(100*i/cues.length)+"%";
    try{
      const out=(await onlineTranslate(part.map(c=>c.text.replace(/\n/g," ")).join("\n"),"auto","ar")).split("\n");
      if(out.length===part.length)part.forEach((c,k)=>c.text=out[k]);
      else for(const c of part)c.text=await onlineTranslate(c.text,"auto","ar");
    }catch{st.textContent="انقطع النت. ترجمنا "+i+" سطر.";return}
    show();
  }
  st.textContent="جاهزة بالعربي: "+cues.length+" سطر.";$("saveSrt").disabled=false;
}
$("sub").onchange=async()=>{
  const f=$("sub").files[0];if(!f)return;
  cues=[];shift=0;show();$("saveSrt").disabled=true;
  try{
    if(f.size>5000000)throw Error();
    cues=parseSubs(await f.text());if(!cues.length)throw Error();
    $("filmStatus").textContent="جهزنا "+cues.length+" سطر ترجمة.";show();
    if($("subAr").checked)arabizeCues();
  }catch{$("filmStatus").textContent="اختر ملف ترجمة سليم أقل من ٥ ميجا."}
};
$("subAr").onchange=()=>{if($("subAr").checked&&cues.length)arabizeCues()};
$("saveSrt").onclick=()=>{
  const body=cues.map((c,i)=>(i+1)+"\n"+stamp(c.from+shift)+" --> "+stamp(c.to+shift)+"\n"+c.text).join("\n\n")+"\n";
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+body],{type:"text/plain"}));a.download="ترجمة.ar.srt";a.click();
};
$("early").onclick=()=>{shift=Math.max(-60,shift-.25);show()};
$("late").onclick=()=>{shift=Math.min(60,shift+.25);show()};
$("font").onclick=()=>{$("font").textContent=$("cue").classList.toggle("big")?"صغّر الخط":"كبّر الخط"};
$("back").onclick=()=>{video.currentTime=Math.max(0,video.currentTime-30)};

/* =========================================================
   جهازي
   ========================================================= */
$("testVoice").onclick=()=>{
  loadVoices();
  const v=pickVoice("ar");
  $("voiceInfo").textContent=v?"الصوت العربي: "+v.name:"ما لقينا صوت عربي مثبّت، بنستخدم صوت الجهاز الافتراضي. تقدر تضيف صوت عربي من إعدادات الجوال ← تسهيلات الاستخدام ← المحتوى المنطوق.";
  speak("هلا والله، الصوت شغّال.","ar",s=>$("voiceInfo").textContent=s);
};
$("caps").textContent=[
  Rec?"السماع: شغّال.":"السماع: غير مدعوم بهالمتصفح.",
  canSpeak()?"النطق: شغّال.":"النطق: غير مدعوم.",
  navigator.mediaDevices?.getUserMedia?"الكاميرا: متاحة.":"الكاميرا: اختر صورة بدالها."
].join(" ");
addEventListener("pagehide",()=>{stopVoice();video.pause();stopListen();stopCam()});
refresh();drawHist();
$("offline").textContent="العبارات الجاهزة والسينما تشتغل بدون نت بعد أول فتح.";
if("serviceWorker" in navigator&&location.protocol==="https:"){
  navigator.serviceWorker.register("./worker.js").then(()=>navigator.serviceWorker.ready).then(()=>{
    $("offline").textContent="محفوظ على جوالك: العبارات الجاهزة والسينما تشتغل بدون نت."
  }).catch(()=>{});
}

/* ---------- ألعاب معرّبة جديدة ---------- */
(async()=>{
  try{
    const r=await fetch("https://ewpsvmajjezdomszoivt.supabase.co/rest/v1/game_packs?select=game_name,published_at&order=published_at.desc&limit=20",
      {headers:{apikey:"sb_publishable_I3s1fEjnS3tq6FiY9cooRg__CiHXYZ7"},cache:"no-store"});
    if(!r.ok)return;
    const rows=(await r.json()).filter(x=>x&&x.game_name&&x.published_at);
    if(!rows.length)return;
    const seen=store.get("packsSeen","");
    if(!seen){store.set("packsSeen",rows[0].published_at);return}
    const fresh=rows.filter(x=>x.published_at>seen);
    if(!fresh.length)return;
    const box=$("news");box.textContent="";
    const b=document.createElement("b");b.textContent=fresh.length===1?"تعريب جديد!":"تعريبات جديدة: "+fresh.length;
    const p=document.createElement("div");p.textContent=[...new Set(fresh.map(x=>x.game_name))].slice(0,5).join("، ");
    const a=document.createElement("a");a.href="../index.html#games";a.textContent="شوفها في المكتبة";
    const ok=document.createElement("button");ok.textContent="شفتها";
    ok.onclick=()=>{store.set("packsSeen",rows[0].published_at);box.hidden=true};
    box.append(b,p,a,ok);box.hidden=false;
  }catch{}
})();
