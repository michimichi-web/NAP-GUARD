(() => {
const $ = id => document.getElementById(id);
const screens = ["home","confirm","nap","challenge","textChallenge","hold","monitor","alert","history"];
const STORE = "napGuard_v2";
let data = loadData();
let mode = "idle", napEnd = 0, napStarted = 0, napDuration = 0, questionIndex = 0, questions = [];
let code = "", inactivityTimer = null, monitorTimer = null, alertTimer = null, alertStart = 0;
let audioCtx = null, oscillator = null, gain = null, alarmLevel = 0;
let holdTimer = null, holdDone = false, lastActivity = Date.now(), currentCycle = 0;

function loadData(){try{return JSON.parse(localStorage.getItem(STORE)) || {history:[],settings:{}}}catch{return {history:[],settings:{}}}}
function saveData(){localStorage.setItem(STORE,JSON.stringify(data))}
function show(id){screens.forEach(s=>$(s).classList.toggle("active",s===id));}
function setStatus(t){$("status").textContent=t}
function toast(t){const el=$("toast");el.textContent=t;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200)}
function fmt(ms){let s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")}
function clock(){const d=new Date();return [d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,"0")).join(":")}
function durationInput(){let m=Number($("minutes").value)||0,s=Number($("seconds").value)||0;return Math.max(0,Math.min(43200,m*60+Math.min(59,s)))*1000}
function saveSettings(){data.settings={minutes:$("minutes").value,seconds:$("seconds").value};saveData()}
function restoreSettings(){if(data.settings){$("minutes").value=data.settings.minutes??30;$("seconds").value=data.settings.seconds??0}}
function vibrate(pattern){if(navigator.vibrate)navigator.vibrate(pattern)}
function audioStart(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioCtx ||= new AC();if(audioCtx.state==="suspended")audioCtx.resume();if(oscillator)return;oscillator=audioCtx.createOscillator();gain=audioCtx.createGain();oscillator.type="square";oscillator.frequency.value=880;gain.gain.value=0;oscillator.connect(gain);gain.connect(audioCtx.destination);oscillator.start()}catch(e){}}
function sound(level=0.12){audioStart();alarmLevel=level;if(gain&&audioCtx){gain.gain.cancelScheduledValues(audioCtx.currentTime);gain.gain.setTargetAtTime(level,audioCtx.currentTime,.08)}}
function beep(level=.12,ms=300){sound(level);vibrate(80);setTimeout(()=>{if(gain&&audioCtx)gain.gain.setTargetAtTime(0,audioCtx.currentTime,.04)},ms)}
function soundOff(){if(gain&&audioCtx)gain.gain.setTargetAtTime(0,audioCtx.currentTime,.05);if(navigator.vibrate)navigator.vibrate(0)}
function stopLoops(){clearInterval(monitorTimer);clearInterval(alertTimer);clearTimeout(inactivityTimer);monitorTimer=alertTimer=inactivityTimer=null;soundOff()}
function setInactivity(){clearTimeout(inactivityTimer);lastActivity=Date.now();if(mode==="challenge"){sound(.035);inactivityTimer=setTimeout(()=>{if(mode==="challenge"){sound(.22);vibrate([180,100,180]);$("feedback").textContent="操作が止まっています。続けて！"}},10000)}}
function makeQuestion(level){let a,b,op;if(level<2){a=12+Math.floor(Math.random()*18);b=2+Math.floor(Math.random()*8);op="×"}else if(level<4){a=15+Math.floor(Math.random()*35);b=3+Math.floor(Math.random()*9);op="×"}else if(Math.random()<.5){b=3+Math.floor(Math.random()*12);let ans=10+Math.floor(Math.random()*20);a=b*ans;op="÷"}else{a=20+Math.floor(Math.random()*80);b=4+Math.floor(Math.random()*15);op="×"}return {a,b,op,answer:op==="×"?a*b:a/b}}
function beginChallenge(){stopLoops();mode="challenge";questionIndex=0;questions=Array.from({length:3},(_,i)=>makeQuestion(currentCycle+i));show("challenge");setStatus("WAKE MISSION");renderQuestion();sound(.035);beep(.12,180);setInactivity();$("answer").value="";$("feedback").textContent="";$("answer").focus()}
function renderQuestion(){$("progress").textContent=`QUESTION ${questionIndex+1} / 3`;const q=questions[questionIndex];$("problem").textContent=`${q.a} ${q.op} ${q.b} = ?`; $("answer").value="";$("feedback").textContent="";$("answer").focus()}
function startTextChallenge(){mode="text";show("textChallenge");code=Array.from({length:4},()=> "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random()*32)]).join("");$("codeWord").textContent=code;$("codeAnswer").value="";$("codeFeedback").textContent="";sound(.035)}
function startNap(){napDuration=durationInput();if(napDuration<=0){toast("1秒以上に設定してね");return}napStarted=Date.now();napEnd=napStarted+napDuration;mode="nap";currentCycle=0;saveSettings();show("nap");setStatus("NAP MODE");audioStart();tick();if("wakeLock" in navigator){navigator.wakeLock.request("screen").catch(()=>{})}}
function finishNap(){mode="challenge";beginChallenge()}
function beginMonitor(){mode="monitor";stopLoops();show("monitor");setStatus("STAY AWAKE");soundOff();scheduleAlert();monitorTimer=setInterval(()=>{if(mode!=="monitor")return;const sec=Math.max(0,Math.ceil((nextAlertAt-Date.now())/1000));$("nextAlert").textContent=fmt(sec*1000)},250)}
let nextAlertAt=0;
function scheduleAlert(){clearTimeout(alertTimer);const delay=(180+Math.floor(Math.random()*121))*1000;nextAlertAt=Date.now()+delay;alertTimer=setTimeout(triggerAlert,delay)}
function triggerAlert(){if(mode!=="monitor")return;mode="alert";alertStart=performance.now();show("alert");setStatus("RESPONSE REQUIRED");$("countdown").textContent="2.00";beep(.22,1700);vibrate([120,70,120]);let end=alertStart+2000;clearInterval(monitorTimer);monitorTimer=null;const render=()=>{if(mode!=="alert")return;const left=Math.max(0,end-performance.now());$("countdown").textContent=(left/1000).toFixed(2);if(left<=0){clearInterval(alertTimer);alertTimer=null;alertMissed()}};alertTimer=setInterval(render,20)}
function alertMissed(){if(mode!=="alert")return;stopLoops();currentCycle++;beginChallenge()}
function alertSuccess(){if(mode!=="alert")return;const elapsed=performance.now()-alertStart;if(elapsed>2000){alertMissed();return}stopLoops();completeSession(true)}
function completeSession(success){mode="done";stopLoops();const ended=Date.now();data.history.unshift({start:napStarted,end:ended,duration:napDuration,actual:Math.max(0,ended-napStarted),success,cycles:currentCycle,stamp:new Date(napStarted).toLocaleString("ja-JP")});saveData();show("home");setStatus("STANDBY");toast("起床完了！記録を保存しました");$("minutes").value=data.settings?.minutes??30;$("seconds").value=data.settings?.seconds??0}
function cancelNap(){if(!confirm("昼寝を中止しますか？"))return;stopLoops();completeSession(false);toast("昼寝を中止しました")}
function tick(){if(mode!=="nap")return;$("remaining").textContent=fmt(napEnd-Date.now());$("currentClock").textContent=clock();if(Date.now()>=napEnd){finishNap();return}setTimeout(tick,250)}
function renderHistory(){const h=data.history;let total=h.reduce((n,x)=>n+(x.duration||0),0);let success=h.filter(x=>x.success).length;$("totalNap").textContent=Math.round(total/60000)+"分";$("successRate").textContent=h.length?Math.round(success/h.length*100)+"%":"--%";$("recordCount").textContent=h.length+"回";$("historyList").innerHTML=h.length?h.map(x=>`<div class="history-item"><span>${escapeHtml(x.stamp||"記録")}</span><span>${fmt(x.duration||0)} / ${x.success?"成功":"中止"}</span></div>`).join(""):'<p class="muted center">まだ記録がありません。</p>'}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("prepareBtn").onclick=()=>{const d=durationInput();if(d<=0){toast("1秒以上に設定してね");return}$("confirmDuration").textContent=fmt(d);show("confirm");setStatus("CONFIRM")};
$("backBtn").onclick=()=>{show("home");setStatus("STANDBY")};
$("startBtn").onclick=()=>{audioStart();startNap()};
$("cancelBtn").onclick=cancelNap;
$("answerForm").onsubmit=e=>{e.preventDefault();if(mode!=="challenge")return;setInactivity();const val=Number($("answer").value);if(val===questions[questionIndex].answer){questionIndex++;if(questionIndex>=3){currentCycle++;startTextChallenge()}else renderQuestion()}else{questionIndex=0;questions=Array.from({length:3},(_,i)=>makeQuestion(currentCycle+i));$("feedback").textContent="不正解。最初の問題からやり直し！";renderQuestion();$("feedback").textContent="不正解。最初の問題からやり直し！";vibrate(180)}};
$("codeSubmit").onclick=()=>{if(mode!=="text")return;if($("codeAnswer").value.trim().toUpperCase()===code){show("hold");mode="hold";setStatus("CONFIRM WAKE")}else{$("codeFeedback").textContent="文字が違うよ。もう一度！";$("codeAnswer").value="";vibrate(120)}};
function holdStart(e){e.preventDefault();if(mode!=="hold")return;holdDone=false;$("holdBtn").textContent="そのまま長押し…";holdTimer=setTimeout(()=>{holdDone=true;beginMonitor()},1500)}
function holdEnd(){clearTimeout(holdTimer);if(!holdDone)$("holdBtn").textContent="長押しして確認"}
$("holdBtn").addEventListener("pointerdown",holdStart);["pointerup","pointerleave","pointercancel"].forEach(ev=>$("holdBtn").addEventListener(ev,holdEnd));
$("stopAlert").onclick=alertSuccess;
$("historyBtn").onclick=()=>{renderHistory();show("history");setStatus("RECORDS")};
$("historyBack").onclick=()=>{show("home");setStatus("STANDBY")};
["minutes","seconds"].forEach(id=>$(id).addEventListener("change",saveSettings));
let resetHold;
$("resetBtn").addEventListener("pointerdown",()=>{resetHold=setTimeout(()=>{if(confirm("設定と昼寝履歴をすべてリセットしますか？")){localStorage.removeItem(STORE);data={history:[],settings:{minutes:30,seconds:0}};restoreSettings();toast("リセットしました")}},1800)});
["pointerup","pointerleave","pointercancel"].forEach(ev=>$("resetBtn").addEventListener(ev,()=>clearTimeout(resetHold)));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&mode==="nap")tick();if(!document.hidden&&mode==="alert"&&performance.now()-alertStart>=2000)alertMissed()});
restoreSettings();$("homeClock").textContent=clock();setInterval(()=>{$("homeClock").textContent=clock()},1000);
})();
