/* Google Apps Script, привязанный к существующей таблице. */
const SHEET_VOTES = "Голоса";
const SHEET_ONLINE = "Онлайн";
const ONLINE_TIMEOUT_SEC = 120;
const ADMIN_EMAIL = "meduzakryt222@gmail.com";
const GOOGLE_CLIENT_ID = "193095894603-4jefaanb9nv73gonatbprs9cuokqua7v.apps.googleusercontent.com";
// Каталог: ключи людей соответствуют аватаркам существующих номинантов.
const PEOPLE = {
 A:["MrAdiviK (Артём младший)","FqXcFS4Q/2026-10-05-171530.png"],
 N:["Медуза (Никита)","Xkzz45Km/avatars-t3y0nyd-KNL8ap6-No-f7bl6w-t1080x1080.jpg"],
 D:["FACTOVSKII (Даня)","G4cmC5jD/2026-10-05-171503.png"],
 M:["Maks (Максим)","23HXm5jb/2026-10-05-171326.png"],
 Z:["Neverst (Назар)","S48rRQvd/2026-10-05-171354.png"],
 S:["Dark Angel (Сагит)","ksD4C14h/2026-10-05-171434.png"],
 T:["Maktraxer (Артём старший)","Gvc0KhBY/2026-10-05-171405.png"],
 E:["Charkagryz (Егор)","yBY1KdJX/2026-10-05-171454.png"],
 P:["Пирожок (Степан)","Zzp13zWY/2026-10-05-173207.png"],
 I:["Тiмур (Тимур)","JFgTmQ8b/2026-10-05-171422.png"],
 F:["FrozEn (Арсений)","tpkhwdCP/images.png"]
};
function people(keys){return keys.split("").map(k=>({name:PEOPLE[k][0],avatar:"https://i.ibb.co/"+PEOPLE[k][1]}));}
function media(name,path,isGame){return {name,avatar:"https://i.ibb.co/"+path,...(isGame?{isGame:true}:{})};}
const CATALOG = {
 "ZV KING":people("ANDMZ"),
 "Фейл года":[
  media("Кража более 10.000 обезьян у Neverst (Назара)",PEOPLE.Z[1]),
  media("Абьюз обезьян (Накрутка обезьян до бесконечности) - MrAdiviK (Артём младший)",PEOPLE.A[1]),
  media("𝕯𝖆𝖗𝖐 𝕬𝖓𝖌𝖊𝖑 (Сагит) Скачал запрет с вирусом",PEOPLE.S[1])
 ],
 "Роблоксер года":people("ADMZSTEP"),
 "Харизма года":people("DNTMS"),
 "Майнкрафтер года":people("NDEMA"),
 "КСер года":people("SNIFE"),
 "Мультигеймер года":people("SNIT"),
 "Игра года":[
  media("R.E.P.O","BbnZsM8/2026-10-05-173736.png",true),
  media("Minecraft","jPGyh167/a28a81253e919298beab2295e39a56b7a5140ef15abdb56135655e5c221b2a3a.avif",true),
  media("ROBLOX","VpNW8jp6/images.jpg",true),
  media("Meccha Chameleon","jvs4cNv0/2026-10-05-173900.png",true),
  media("Counter Strike 2","Q3pwKhXk/2026-10-05-173923.png",true),
  media("SiGame","8nBwS5z4/2026-10-05-173937.png",true),
  media("Dub Together","zWSvZkZg/2026-11-28-175831.png",true)
 ],
 "Актив года":people("DMZSNEA"),
 "AFK года":people("ZPTFI"),
 "Бот года":[media("Обезьянки-бот","Ngn0f23b/2026-11-28-180308.png"),media("Dyno","F4Xz5khC/2026-11-28-180351.png"),media("Музыка из ВКонтакте","mr3dP31N/2026-11-28-180439.png")],
 "Роблокс-режим года":[media("Skibi defense","HMs1S1D/no-Filter.webp",true),media("Alliance Tower Defense","HTB1fGMR/no-Filter.webp",true),media("Jujutsu shenanigans","vxszjKRz/11.webp",true),media("Rivals","VcgC6XKD/111no-Filter.webp",true),media("Toilet Tower Defense","rKYbDGBR/n22o-Filter.webp",true),media("DOORS","XrGbpQDR/n12o-Filter.webp",true)],
 "Тик токер года":people("ADSN")
};
function doPost(e){
  try{
    const data=JSON.parse(e.postData.contents);
    const action=data.action || "vote", p=data.params || data;
    if(action==="ping")return jsonResponse(handlePing({parameter:p}));
    if(action==="online")return jsonResponse(handleOnline());
    if(!["vote","myVotes","delete","deleteAll"].includes(action))throw new Error("Неизвестное действие");
    const user=verifyGoogle(p.credential);
    const lock=LockService.getScriptLock();lock.waitLock(15000);
    try{
      const sheet=votesSheet();
      if(action==="vote"){
        if(!CATALOG[p.category] || !CATALOG[p.category].some(n=>n.name===p.nominee))throw new Error("Неизвестный номинант");
        const votes=readVotes(sheet,user.email);
        if(!votes[p.category])sheet.appendRow([new Date(),p.category,p.nominee,safeCell(user.name),safeCell(user.email)]);
      }
      if(action==="delete" || action==="deleteAll"){
        const rows=sheet.getDataRange().getValues();
        for(let i=rows.length-1;i>0;i--){
          if(normalizeEmail(rows[i][4])===user.email && (action==="deleteAll" || String(rows[i][1])===p.category))sheet.deleteRow(i+1);
        }
      }
      return jsonResponse({ok:true,votes:readVotes(sheet,user.email)});
    }finally{lock.releaseLock();}
  }catch(err){return jsonResponse({ok:false,error:String(err.message || err)});}
}
function doGet(e){
  const action=e && e.parameter && e.parameter.action;
  if(action==="online")return jsonResponse(handleOnline());
  return jsonResponse({ok:!action,info:"ZV-AWARDS API: используйте POST"});
}
function verifyGoogle(credential){
  if(typeof credential!=="string" || credential.length>10000 || credential.split(".").length!==3)throw new Error("Войдите через Google");
  const response=UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential),{muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw new Error("Вход устарел. Войдите заново");
  const token=JSON.parse(response.getContentText());
  if(token.aud!==GOOGLE_CLIENT_ID || !["accounts.google.com","https://accounts.google.com"].includes(token.iss) || Number(token.exp)*1000<=Date.now() || String(token.email_verified)!=="true")throw new Error("Недействительный Google-аккаунт");
  return {email:normalizeEmail(token.email),name:token.name || token.email};
}
function normalizeEmail(value){return String(value || "").trim().toLowerCase();}
function safeCell(value){const s=String(value || "");return /^[=+@\-]/.test(s)?"'"+s:s;}
function votesSheet(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  const sheet=ss.getSheetByName(SHEET_VOTES) || ss.insertSheet(SHEET_VOTES);
  if(!sheet.getLastRow())sheet.appendRow(["Время","Номинация","Номинант","Имя","Email"]);
  return sheet;
}
function readVotes(sheet,email){
  const votes={};
  sheet.getDataRange().getValues().slice(1).forEach(row=>{if(normalizeEmail(row[4])===email && row[1] && row[2])votes[String(row[1])]=String(row[2]);});
  return votes;
}
function handlePing(e){
  const sid=String(e.parameter.sid || "").slice(0,120);
  if(!/^s_[a-z0-9_]+$/i.test(sid))return {ok:false};
  const cache=CacheService.getScriptCache();
  if(cache.get('ping:'+sid))return handleOnline();
  // Счётчик не ждёт блокировку голосования и не растит лист бесконечно.
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1))return {ok:false,error:'Счётчик занят'};
  try{
    cache.put('ping:'+sid,'1',20);
    const sheet=onlineSheet();cleanupOnlineSheet(sheet);
    const rows=sheet.getDataRange().getValues();
    const index=rows.findIndex((r,i)=>i>0 && String(r[0])===sid);
    if(index>0)sheet.getRange(index+1,2).setValue(new Date());else if(rows.length<=300)sheet.appendRow([sid,new Date()]);
    return {ok:true,online:countOnline(sheet)};
  }finally{lock.releaseLock();}
}
function onlineSheet(){
  const ss=SpreadsheetApp.getActiveSpreadsheet();const sheet=ss.getSheetByName(SHEET_ONLINE)||ss.insertSheet(SHEET_ONLINE);
  if(!sheet.getLastRow())sheet.appendRow(["sessionId","lastSeen"]);return sheet;
}
function handleOnline(){return {ok:true,online:countOnline(onlineSheet())};}
function cleanupOnlineSheet(sheet){
  const rows=sheet.getDataRange().getValues();
  for(let i=rows.length-1;i>0;i--)if(!new Date(rows[i][1]).getTime() || Date.now()-new Date(rows[i][1]).getTime()>ONLINE_TIMEOUT_SEC*1000)sheet.deleteRow(i+1);
}
function countOnline(sheet){return sheet.getDataRange().getValues().slice(1).filter(r=>Date.now()-new Date(r[1]).getTime()<=ONLINE_TIMEOUT_SEC*1000).length;}
function jsonResponse(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function escapeHtml(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function sendStatsEmail(){
  const rows=votesSheet().getDataRange().getValues(), latest={};
  rows.slice(1).forEach(r=>{if(r[1] && r[2] && r[4])latest[JSON.stringify([String(r[1]),normalizeEmail(r[4])])]=r;});
  const actual=Object.values(latest);
  const catalog=JSON.parse(JSON.stringify(CATALOG));
  actual.forEach(r=>{const cat=String(r[1]),name=String(r[2]);if(!catalog[cat])catalog[cat]=[];if(!catalog[cat].some(n=>n.name===name))catalog[cat].push({name});});
  let html='<div style="font-family:Arial,sans-serif;background:#200c10;color:#ffe0d3;padding:24px;max-width:800px"><h1>ZV-AWARDS — статистика</h1><p>Всего голосов: '+actual.length+'</p><p>'+escapeHtml(new Date().toLocaleString("ru-RU"))+'</p>';
  Object.keys(catalog).forEach(category=>{
    const catRows=actual.filter(r=>String(r[1])===category);
    html+='<h2 style="color:#ffab8c">'+escapeHtml(category)+' — '+catRows.length+'</h2>';
    const nominees=catalog[category].map(n=>({n,rows:catRows.filter(r=>String(r[2])===n.name)})).sort((a,b)=>b.rows.length-a.rows.length);
    nominees.forEach(({n,rows})=>{
      html+='<div style="padding:12px;margin-bottom:12px;background:#382024;border-radius:12px">';
      if(n.avatar)html+='<img src="'+escapeHtml(n.avatar)+'" alt="'+escapeHtml(n.name)+'" width="'+(n.isGame?144:72)+'" height="'+(n.isGame?81:72)+'" style="object-fit:cover;border-radius:12px;vertical-align:middle;margin-right:12px">';
      html+='<b>'+escapeHtml(n.name)+' — '+rows.length+' ('+(catRows.length?(rows.length/catRows.length*100).toFixed(1):'0.0')+'%)</b><div style="font-size:12px;line-height:1.7;margin-top:8px">';
      rows.forEach(r=>{html+=escapeHtml(String(r[0]))+' — '+escapeHtml(r[3])+' ('+escapeHtml(r[4])+')<br>';});html+='</div></div>';
    });
  });
  html+='</div>';
  MailApp.sendEmail({to:ADMIN_EMAIL,subject:"ZV-AWARDS: статистика голосования ("+actual.length+" голосов)",body:"Всего голосов: "+actual.length,htmlBody:html});
}
function setupHourlyStatsTrigger(){
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="sendStatsEmail").forEach(t=>ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendStatsEmail").timeBased().everyHours(1).create();
}
