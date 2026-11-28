/* Подтверждённые сервером голоса, отдельно для каждого Google-аккаунта. */
let localImages = {};
function nomineeImage(url){return localImages[url] || url;}
fetch('assets/manifest.json').then(r=>r.json()).then(map=>{
  localImages=map;renderVoteCards();
  if(currentNomination)refreshNominationUI(currentNomination);
}).catch(()=>{});
let googleCredential = "";
let votesBusy = false;
let votesReady = false;
let accountEpoch = 0;
function votesKey(){return LS_VOTES + ":" + currentUser.email.toLowerCase();}
function loadMyVotes(){
  try { return currentUser ? JSON.parse(localStorage.getItem(votesKey()) || "{}") : {}; }
  catch(e){return {};}
}
function saveMyVotes(v){
  if(currentUser){try{localStorage.setItem(votesKey(),JSON.stringify(v));}catch(e){showToast("Не удалось сохранить копию на устройстве. Голос остаётся в таблице.","info");}}
  renderVoteCards();
}
function renderVoteCards(){
  document.querySelectorAll(".nomination-card").forEach(card=>{
    const category = card.dataset.category;
    card.querySelectorAll(".card-choice-image,.card-choice-name").forEach(el=>el.remove());
    const chosen = (nomineesDatabase[category] || []).find(n=>n.name === userVotes[category]);
    card.classList.toggle("has-choice",!!chosen);
    if(!chosen)return;
    const image = document.createElement("img");
    image.className = "card-choice-image" + (chosen.isGame ? " banner" : "");
    image.src = nomineeImage(chosen.avatar); image.alt = chosen.name; image.referrerPolicy = "no-referrer";
    image.onerror = ()=>imageFallback(image,chosen.name);
    const name = document.createElement("div");name.className="card-choice-name";name.textContent=chosen.name;
    card.insertBefore(image,card.querySelector("h3"));card.insertBefore(name,card.querySelector("h3"));
  });
}
function imageFallback(img,name){
  img.onerror=null;
  const label = (name || "ZV").slice(0,2).replace(/[<>&"']/g,"");
  img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#402322"/><text x="160" y="105" text-anchor="middle" font-family="Arial" font-size="48" fill="#ffe0d3">'+label+'</text></svg>');
  img.title="Изображение временно недоступно: "+name;
}
async function authenticatedAPI(action,params={}){
  if(!googleCredential){onAuthClick();return {ok:false,error:"Войдите через Google для связи с таблицей."};}
  return callAPI(action,{...params,credential:googleCredential});
}
let syncSequence=0;
async function syncMyVotes(){
  const sequence=++syncSequence;
  const epoch=accountEpoch;
  votesReady=false;
  const result=await authenticatedAPI("myVotes");
  if(epoch!==accountEpoch || sequence!==syncSequence)return;
  if(result.ok && result.votes){
    userVotes=result.votes;votesReady=true;saveMyVotes(userVotes);
    if(currentNomination)refreshNominationUI(currentNomination);
  }else showToast("Не удалось восстановить голоса. Выбор на устройстве сохранён; повторите вход после восстановления связи.","error");
}
async function handleGoogleCredential(response){
  try{
    const payload=parseJwt(response.credential);
    if(!payload.email)throw new Error("Нет email");
    accountEpoch++;googleCredential=response.credential;
    currentUser={name:payload.name||payload.email,email:payload.email,picture:payload.picture||""};
    localStorage.setItem(LS_USER,JSON.stringify(currentUser));
    userVotes=loadMyVotes();updateAuthUI();renderVoteCards();
    await syncMyVotes();
  }catch(e){showToast("Ошибка входа через Google","error");}
}
function doLogout(){
  accountEpoch++;googleCredential="";votesReady=false;currentUser=null;userVotes={};
  localStorage.removeItem(LS_USER);updateAuthUI();renderVoteCards();
  closeModal("nomination-modal");
  if(window.google && google.accounts)google.accounts.id.disableAutoSelect();
  showToast("Вы вышли. Голоса сохранены в таблице.","info");
}
async function submitVote(category,name){
  if(votesBusy)return;
  if(!currentUser || !googleCredential){showToast("Подтвердите вход через Google, чтобы сохранить голос.","info");requestGoogleLogin();return;}
  const epoch=accountEpoch;
  if(!votesReady){await syncMyVotes();if(!votesReady || epoch!==accountEpoch)return;}
  if(userVotes[category]){refreshNominationUI(category);return;}
  await mutateVote("vote",{category,nominee:name});
}
async function cancelVote(category,name){
  if(votesBusy || userVotes[category]!==name)return;
  const epoch=accountEpoch;
  if(!votesReady){await syncMyVotes();if(!votesReady || epoch!==accountEpoch || userVotes[category]!==name)return;}
  await mutateVote("delete",{category});
}
async function mutateVote(action,params){
  if(!googleCredential){requestGoogleLogin();return;}
  votesBusy=true;const epoch=accountEpoch;
  syncSequence++;
  refreshNominationUI(currentNomination);
  const result=await authenticatedAPI(action,params);
  if(epoch===accountEpoch){
    if(result.ok && result.votes){userVotes=result.votes;saveMyVotes(userVotes);showToast(action==="vote"?"Спасибо за ваш голос!":"Выбор отменён.","success");}
    else {
      showToast("Ответ таблицы не получен. Проверяем, сохранился ли выбор…","info");
      await syncMyVotes();
    }
  }
  votesBusy=false;
  if(currentNomination)refreshNominationUI(currentNomination);
}
async function resetMyVotes(){
  if(votesBusy || !currentUser)return;
  const epoch=accountEpoch;
  if(!votesReady){await syncMyVotes();if(!votesReady || epoch!==accountEpoch)return;}
  if(confirm("Удалить все ваши голоса из таблицы?"))await mutateVote("deleteAll",{});
}
function requestGoogleLogin(){
  if(!window.google || !google.accounts){showToast("Google недоступен. Проверьте соединение и повторите вход.","error");return;}
  initGoogle();google.accounts.id.prompt(n=>{if(n.isNotDisplayed() || n.isSkippedMoment())renderFallbackGoogleButton();});
}
function renderFallbackGoogleButton(){
  let holder=document.getElementById("g-fallback");
  if(!holder){
    holder=document.createElement("div");holder.id="g-fallback";
    holder.style.cssText="position:fixed;top:130px;right:16px;z-index:4000;padding:16px;background:#2a1608;border:1px solid #d4af37;border-radius:12px";
    const close=document.createElement("button");close.textContent="Закрыть";close.style.cssText="display:block;margin-bottom:12px;min-height:44px;padding:8px 16px";close.onclick=()=>holder.remove();holder.appendChild(close);
    const button=document.createElement("div");button.id="google-button";holder.appendChild(button);document.body.appendChild(holder);
  }
  google.accounts.id.renderButton(document.getElementById("google-button"),{type:"standard",theme:"outline",size:"large",width:280});
}
function onAuthClick(){
  if(currentUser && googleCredential){toggleProfileMenu();return;}
  requestGoogleLogin();
}
/* Карточки доступны для просмотра до входа; отправка голоса требует Google. */
const extraGrid=document.getElementById("extra-nominations");
const extraIcons=["fa-moon","fa-robot","fa-cubes","fa-video"];
EXTRA_CATEGORIES.forEach((category,index)=>{
  const card=document.createElement("div");card.className="nomination-card";
  card.innerHTML='<i class="nom-icon fa-solid '+extraIcons[index]+'" aria-hidden="true"></i><h3>'+escapeHtml(category)+'</h3>';
  card.onclick=()=>openNomination(category);extraGrid.appendChild(card);
});
document.querySelectorAll(".nomination-card").forEach(card=>{
  card.dataset.category=card.querySelector("h3").textContent;
  card.setAttribute("role","button");card.tabIndex=0;
  card.addEventListener("keydown",e=>{if(e.key==="Enter" || e.key===" "){e.preventDefault();card.click();}});
});
userVotes=loadMyVotes();renderVoteCards();
window.addEventListener("storage",e=>{if(currentUser && e.key===votesKey()){userVotes=loadMyVotes();renderVoteCards();if(currentNomination)refreshNominationUI(currentNomination);}});
