/* Авторынок — клиентская часть. Объявления и настройки: app/data.json */
(function(){
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const nf=new Intl.NumberFormat('ru-RU');
const kzt=n=>nf.format(Math.round(n))+' ₸';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const uuid=()=>(crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]%16;return(c==='x'?r:(r&3|8)).toString(16)}));
const CITIES=['Алматы','Астана','Шымкент','Караганда','Актобе','Тараз','Павлодар','Усть-Каменогорск','Семей','Атырау','Костанай','Кызылорда','Уральск','Петропавловск','Актау','Талдыкорган','Туркестан','Кокшетау','Экибастуз','Жезказган','Кордай','Арыс','Бурное','Байконур','Кентау','Кульсары'];
const BODIES=['Седан','Хэтчбек','Универсал','Кроссовер','Внедорожник','Минивэн','Купе','Пикап','Микроавтобус','Фургон'];
let SITE={}, L=[];
const REG={KZ:'Казахстан (KZ)',AM:'Армения (AM)',RU:'Россия (RU)',KG:'Кыргызстан (KG)',UZ:'Узбекистан (UZ)',GE:'Грузия (GE)',BY:'Беларусь (BY)'};
const isSold=o=>o.status==='sold';
const title=o=>`${o.brand} ${o.model}`;
const tel=p=>'tel:'+String(p).replace(/[^\d+]/g,'');
const wa=p=>{let d=String(p).replace(/\D/g,'');if(d.length===11&&d[0]==='8')d='7'+d.slice(1);return 'https://wa.me/'+d};
const num=v=>{const n=parseInt(String(v).replace(/\D/g,''),10);return isNaN(n)?null:n};
function plural(n,f){const a=n%10,b=n%100;return f[(a===1&&b!==11)?0:(a>=2&&a<=4&&(b<10||b>=20))?1:2]}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2800)}
const IC={y:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',e:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10h3l2-3h6v3h3v8h-3l-2 2H8l-2-3H4Z"/></svg>',g:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><path d="M6 8v8M18 8v4H6"/></svg>',m:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/></svg>',pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/></svg>'};
const CAR_SVG='<svg viewBox="0 0 160 70" aria-hidden="true"><path d="M8 52V40c0-3 2-5 4.5-6l14-4 15-18c2.5-3 6-4.5 9.5-4.5h48c3.6 0 7 1.6 9.4 4.4l15 17.6 16 4.6c3 .9 5 3.6 5 6.7V52Z" fill="#9CCFDE"/><circle cx="40" cy="54" r="12" fill="#0B3B52"/><circle cx="122" cy="54" r="12" fill="#0B3B52"/></svg>';
const photo=(o,i)=>o.photos&&o.photos[i]?`<img src="${/^data:/.test(o.photos[i])?o.photos[i]:'/'+esc(o.photos[i])}" alt="${esc(title(o))}, ${o.year}, фото ${i+1}" loading="lazy" decoding="async">`:`<div class="no-photo">${CAR_SVG}</div>`;

async function sendLead(payload){
  if(window.__AVTO_PREVIEW__) return {id:'ДЕМО (в демо-версии заявка не отправляется)'};
  const res=await fetch('/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'same-origin'});
  let b={};try{b=await res.json()}catch(e){}
  if(!res.ok)throw new Error(b.error||'Не удалось отправить заявку.');
  return b;
}
const contactHint=()=>SITE.telegram?`Напишите нам в Telegram: ${SITE.telegram.replace('https://','')}`:'';

let favs=new Set(store.get('avto-favs',[]));
const st={brand:'',city:'',body:'',kpp:'',min:'',max:'',ymin:'',ymax:'',q:'',act:false,fav:false,sort:'new',shown:12};

function filtered(){
  const q=st.q.trim().toLowerCase(),mn=num(st.min),mx=num(st.max),ymn=num(st.ymin),ymx=num(st.ymax);
  const a=L.filter(o=>(!st.brand||o.brand===st.brand)&&(!st.city||o.city===st.city)&&(!st.body||o.body===st.body)&&
    (!st.kpp||String(o.transmission||'').startsWith(st.kpp))&&(mn==null||o.priceKzt>=mn)&&(mx==null||o.priceKzt<=mx)&&
    (ymn==null||o.year>=ymn)&&(ymx==null||o.year<=ymx)&&(!st.act||!isSold(o))&&(!st.fav||favs.has(o.id))&&
    (!q||[o.brand,o.model,o.city,o.body||'',o.description].join(' ').toLowerCase().includes(q)));
  const s={new:(x,y)=>(isSold(x)-isSold(y))||String(y.addedAt||'').localeCompare(String(x.addedAt||'')),pa:(x,y)=>x.priceKzt-y.priceKzt,pd:(x,y)=>y.priceKzt-x.priceKzt,yd:(x,y)=>y.year-x.year,ya:(x,y)=>x.year-y.year}[st.sort];
  return a.sort(s);
}
function specs(o){return [`<span>${IC.y}${o.year}</span>`,o.engine?`<span>${IC.e}${String(o.engine).replace('.',',')} л</span>`:'',o.transmission?`<span>${IC.g}${esc(String(o.transmission).split(',')[0])}</span>`:'',o.mileage!=null?`<span>${IC.m}${nf.format(o.mileage)} км</span>`:''].join('')}
function card(o){
  const fav=favs.has(o.id);
  return `<article class="card${isSold(o)?' sold':''}" data-id="${esc(o.id)}" tabindex="0" aria-label="${esc(title(o))}, ${o.year}, ${esc(o.city)}, ${kzt(o.priceKzt)}">
  <div class="card-media">${photo(o,0)}
   <div class="badge">${isSold(o)?'<span class="sold">Продано</span>':''}${o.registration?`<span class="${o.registration==='KZ'?'kz':'reg'}">Учёт ${esc(o.registration)}</span>`:''}</div>
   <button class="heart" data-fav="${esc(o.id)}" aria-pressed="${fav}" aria-label="${fav?'Убрать из избранного':'Добавить в избранное'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z"/></svg></button>
   <div class="price-tag">${kzt(o.priceKzt)}</div></div>
  <div class="card-body"><h3>${esc(title(o))}</h3><div class="specs">${specs(o)}</div>
   <div class="card-foot"><span class="addr">${IC.pin}${esc(o.city)}</span><span class="go">Подробнее →</span></div></div></article>`;
}
function render(){
  const list=filtered(),cards=$('#cards');
  const active=!!st.brand+!!st.city+!!st.body+!!st.kpp+!!(st.min||st.max)+!!(st.ymin||st.ymax)+!!st.q+st.act+st.fav;
  $('#count').innerHTML=`Найдено <b>${list.length}</b> ${plural(list.length,['автомобиль','автомобиля','автомобилей'])}`;
  $('#fOpen').textContent=active?`Фильтры (${active})`:'Фильтры';$('#showAll').hidden=!active;
  if(!L.length){cards.innerHTML=`<div class="empty"><h3>Скоро здесь появятся объявления</h3><p>Свежие авто уже публикуются в нашем Telegram-канале.</p>${SITE.telegram?`<a class="btn btn-primary btn-sm" href="${esc(SITE.telegram)}" target="_blank" rel="noopener">Открыть канал</a>`:''}</div>`;$('#moreBtn').hidden=true;return}
  if(!list.length){cards.innerHTML=`<div class="empty"><h3>По этим условиям авто нет</h3><p>Измените марку, город или цену. Новые объявления появляются каждый день.</p><button class="btn btn-primary btn-sm" data-reset>Сбросить фильтры</button></div>`;$('#moreBtn').hidden=true;return}
  cards.innerHTML=list.slice(0,st.shown).map(card).join('');$('#moreBtn').hidden=list.length<=st.shown;
}
function syncUI(){
  $('#fBrand').value=st.brand;$('#fCity').value=st.city;$('#fBody').value=st.body;$('#fMin').value=st.min;$('#fMax').value=st.max;$('#fYmin').value=st.ymin;$('#fYmax').value=st.ymax;$('#fQ').value=st.q;
  $('#fAct').checked=st.act;$('#fFav').checked=st.fav;$('#sort').value=st.sort;
  $('#fKpp').value=st.kpp;
  $$('#cityStrip .city').forEach(c=>c.setAttribute('aria-pressed',c.dataset.brand===st.brand));
}
function update(){st.shown=12;syncUI();render()}
function reset(){Object.assign(st,{brand:'',city:'',body:'',kpp:'',min:'',max:'',ymin:'',ymax:'',q:'',act:false,fav:false});update()}
function setFavCount(){const n=favs.size,b=$('#favNum');b.textContent=n;b.hidden=!n}
function toggleFav(id){favs.has(id)?favs.delete(id):favs.add(id);store.set('avto-favs',[...favs]);setFavCount();toast(favs.has(id)?'Добавлено в избранное':'Удалено из избранного');
  $$('[data-fav]').filter(b=>b.dataset.fav===id).forEach(b=>{b.setAttribute('aria-pressed',favs.has(id))});const mf=$('#objFav');if(mf&&mf.dataset.id===id)mf.textContent=favs.has(id)?'В избранном':'В избранное';if(st.fav)render()}

let lastFocus=null;
function openModal(m){lastFocus=document.activeElement;m.hidden=false;document.documentElement.style.overflow='hidden';setTimeout(()=>$('.modal-close',m).focus(),30)}
function closeModal(m){if(m.hidden)return;m.hidden=true;if($$('.modal').every(x=>x.hidden))document.documentElement.style.overflow='';if(lastFocus&&lastFocus.focus)lastFocus.focus()}
const clearHash=()=>{if(/^#car-/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)};

function openCar(id){
  const o=L.find(x=>x.id===id);if(!o)return;const sold=isSold(o),n=Math.max(1,(o.photos||[]).length);
  const rows=[['Марка',o.brand],['Модель',o.model],['Год выпуска',o.year],...(o.engine?[['Объём двигателя',String(o.engine).replace('.',',')+' л']]:[]),...(o.transmission?[['Коробка',o.transmission]]:[]),...(o.body?[['Кузов',o.body]]:[]),...(o.fuel?[['Топливо',o.fuel]]:[]),...(o.drive?[['Привод',o.drive]]:[]),...(o.mileage!=null?[['Пробег',nf.format(o.mileage)+' км']]:[]),['Город',o.city],...(o.registration?[['Учёт',REG[o.registration]||o.registration]]:[]),...(o.origin?[['Происхождение',o.origin]]:[]),...(o.condition?[['Состояние',o.condition]]:[]),...(o.minuses?[['Минусы',o.minuses]]:[])];
  $('#objBody').innerHTML=`<div class="obj">
   <div><div class="gal-main" id="galMain">${photo(o,0)}</div>
    ${n>1?`<div class="thumbs">${o.photos.map((_,i)=>`<button data-i="${i}" aria-current="${i===0}" aria-label="Фото ${i+1}">${photo(o,i)}</button>`).join('')}</div>`:''}</div>
   <div><h2 id="objTitle">${esc(title(o))}, ${o.year}</h2><p class="sub">${esc(o.city)}${o.addedAt?`, объявление от ${new Date(o.addedAt).toLocaleDateString('ru-RU')}`:''}</p>
    <div class="price-kzt">${kzt(o.priceKzt)}</div>
    ${sold?'<div class="mini-calc"><b>Автомобиль продан.</b> Похожие авто ищите в каталоге и в нашем Telegram-канале.</div>':''}
    <div class="tbl">${rows.map(([k,v])=>`<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <div class="obj-acts"><button class="btn btn-ghost" id="objFav" data-id="${esc(o.id)}">${favs.has(o.id)?'В избранном':'В избранное'}</button><button class="btn btn-ghost" id="objShare">Поделиться</button></div></div>
   <div class="obj-desc"><div><h3>Описание</h3><p class="mt10 muted">${esc(o.description)}</p><p class="mt16 muted">Код объявления: ${esc(o.id)}</p>
     <div class="warn mt16">Не переносите предоплату до осмотра автомобиля и проверки документов. <a href="#safety" data-close-link>Советы по безопасной сделке</a></div></div>
    <div class="seller-box">${sold?'<b>Объявление закрыто</b>':`<span class="muted">${o.contactVia==='messengers'?'WhatsApp / Telegram владельца':o.sellerPhone2?'Телефоны владельца':'Телефон владельца'}</span>${o.contactVia==='messengers'?`<span class="tel">${esc(o.sellerPhone)}</span>`:`<a class="tel" href="${tel(o.sellerPhone)}">${esc(o.sellerPhone)}</a>`}${o.sellerPhone2?`<a class="tel" href="${tel(o.sellerPhone2)}">${esc(o.sellerPhone2)}</a>`:''}
     ${o.contactVia==='messengers'?`<div class="warn">Владелец просит писать только в WhatsApp или Telegram, без звонков.</div><div class="obj-acts"><a class="btn btn-primary" href="${wa(o.sellerPhone)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn btn-ghost" href="https://t.me/+${wa(o.sellerPhone).split('/').pop()}" target="_blank" rel="noopener">Telegram</a></div>`:`<div class="obj-acts"><a class="btn btn-primary" href="${tel(o.sellerPhone)}">Позвонить</a><a class="btn btn-ghost" href="${wa(o.sellerPhone)}" target="_blank" rel="noopener">WhatsApp</a></div>`}
     <span class="muted">Скажите, что нашли объявление на «${esc(SITE.name||'Авторынок')}».</span>`}
     ${SITE.telegram?`<a class="btn btn-ghost" href="${esc(SITE.telegram)}" target="_blank" rel="noopener">Наш Telegram-канал</a>`:''}</div></div></div>`;
  $$('.thumbs button',$('#objBody')).forEach(b=>b.onclick=()=>{const i=+b.dataset.i;$('#galMain').innerHTML=photo(o,i);$$('.thumbs button').forEach(x=>x.setAttribute('aria-current',x===b))});
  $('#objFav').onclick=()=>toggleFav(o.id);
  $('#objShare').onclick=async()=>{const url=location.origin+location.pathname+'#car-'+o.id;try{if(navigator.share)await navigator.share({title:`${title(o)}, ${o.year}`,url});else{await navigator.clipboard.writeText(url);toast('Ссылка скопирована')}}catch(e){}};
  const l=$('[data-close-link]',$('#objBody'));if(l)l.onclick=()=>{clearHash();closeModal($('#objModal'))};
  const m=$('#objModal');if(m.hidden)openModal(m);else $('.modal-panel',m).scrollTop=0;
}
function route(){const m=/^#car-([A-Za-z0-9-]+)$/.exec(location.hash);if(m)openCar(m[1]);else closeModal($('#objModal'))}

function policies(){return window.AVTO_POLICIES?window.AVTO_POLICIES(SITE,esc):{privacy:'',terms:'',cookies:''}}

function telegramMiniApp(){
  if(!/tgWebApp(Data|Version|Platform)/.test(location.hash+location.search))return;
  const sc=document.createElement('script');sc.src='https://telegram.org/js/telegram-web-app.js';
  sc.onload=()=>{try{const tg=window.Telegram&&Telegram.WebApp;if(!tg)return;tg.ready();tg.expand();tg.setHeaderColor&&tg.setHeaderColor('#F5F9FA');tg.setBackgroundColor&&tg.setBackgroundColor('#F5F9FA')}catch(e){}
    try{if(/tgWebApp/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)}catch(e){}};
  document.head.appendChild(sc);
}

function applySite(){
  $$('[data-site]').forEach(el=>{const v=SITE[el.dataset.site];if(v)el.textContent=v});
  $$('[data-site-link]').forEach(el=>{const k=el.dataset.siteLink,v=SITE[k];if(!v){(el.closest('li')||el).hidden=true;return}el.href=k==='email'?'mailto:'+v:k==='phone'?tel(v):v;if(el.dataset.text)el.textContent=v});
  $$('[data-operator]').forEach(el=>{el.hidden=!SITE.operator;if(SITE.operator)el.textContent='Оператор: '+SITE.operator});
  const bot=SITE.bot?String(SITE.bot).replace(/^@/,''):'';
  $$('[data-bot-row]').forEach(el=>{el.hidden=!bot});$$('[data-site-bot]').forEach(el=>{el.hidden=!bot;if(bot){el.href='https://t.me/'+bot;el.textContent=el.dataset.label||'@'+bot}});
  $('#year').textContent=new Date().getFullYear();
}

function bind(){
  const brands=[...new Set(L.map(o=>o.brand))].sort();
  const fill=(sel,arr)=>arr.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;$(sel).appendChild(o)});
  fill('#hBrand',brands);fill('#fBrand',brands);fill('#hCity',CITIES);fill('#fCity',CITIES);fill('#sCity',CITIES);fill('#fBody',BODIES);
  const usedCities=CITIES.filter(c=>L.some(o=>o.city===c));
  $('#cityStrip').closest('.brands').hidden=brands.length<1;
  $('#cityStrip').innerHTML=`<button class="city" type="button" data-brand="" aria-pressed="true">Все марки <span>${L.length}</span></button>`+brands.map(b=>`<button class="city" type="button" data-brand="${esc(b)}" aria-pressed="false">${esc(b)} <span>${L.filter(o=>o.brand===b).length}</span></button>`).join('');
  const act=L.filter(o=>!isSold(o)).length;
  $('#heroStats').innerHTML=`<div class="stat"><b>${act}</b><span>${plural(act,['авто','авто','авто'])} в продаже</span></div><div class="stat"><b>${usedCities.length}</b><span>${plural(usedCities.length,['город','города','городов'])}</span></div><div class="stat"><b>0 ₸</b><span>комиссия</span></div>`;
  $('#heroNote').textContent=L.length?`Поиск по ${L.length} ${plural(L.length,['объявлению','объявлениям','объявлениям'])} от владельцев.`:'';

  [['#fBrand','brand'],['#fCity','city'],['#fBody','body'],['#sort','sort']].forEach(([s,k])=>$(s).onchange=e=>{st[k]=e.target.value;update()});
  [['#fMin','min'],['#fMax','max'],['#fYmin','ymin'],['#fYmax','ymax'],['#fQ','q']].forEach(([s,k])=>$(s).addEventListener('input',e=>{st[k]=e.target.value;st.shown=12;render()}));
  [['#fAct','act'],['#fFav','fav']].forEach(([s,k])=>$(s).onchange=e=>{st[k]=e.target.checked;update()});
  $('#fKpp').onchange=e=>{st.kpp=e.target.value;update()};
  $('#fReset').onclick=reset;$('#showAll').onclick=()=>{reset();$('#catalog').scrollIntoView()};
  $('#moreBtn').onclick=()=>{st.shown+=12;render()};
  $('#cityStrip').onclick=e=>{const b=e.target.closest('.city');if(!b)return;st.brand=b.dataset.brand;update()};
  const openF=()=>{$('#filters').classList.add('open');$('#scrim').classList.add('on')},closeF=()=>{$('#filters').classList.remove('open');$('#scrim').classList.remove('on')};
  $('#fOpen').onclick=openF;$('#fclose').onclick=closeF;$('#fApply').onclick=closeF;$('#scrim').onclick=closeF;

  $('#heroSearch').onsubmit=e=>{e.preventDefault();Object.assign(st,{brand:$('#hBrand').value,city:$('#hCity').value,max:$('#hMax').value,min:'',ymin:$('#hYear').value,ymax:'',act:false,fav:false,q:''});update();$('#catalog').scrollIntoView()};

  const burger=$('#burger'),closeMenu=()=>{$('#mnav').classList.remove('open');burger.setAttribute('aria-expanded','false')};
  burger.onclick=()=>{$('#mnav').classList.add('open');burger.setAttribute('aria-expanded','true');$('#mclose').focus()};
  $('#mclose').onclick=closeMenu;$$('#mnav a').forEach(a=>a.addEventListener('click',closeMenu));

  $('#favBtn').onclick=()=>{st.fav=true;update();$('#catalog').scrollIntoView();if(!favs.size)toast('В избранном пока пусто')};
  $('#cards').addEventListener('click',e=>{if(e.target.closest('[data-reset]'))return reset();const h=e.target.closest('[data-fav]');if(h){e.stopPropagation();return toggleFav(h.dataset.fav)}const c=e.target.closest('.card');if(c)location.hash='car-'+c.dataset.id});
  $('#cards').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('card')){e.preventDefault();location.hash='car-'+e.target.dataset.id}});

  $$('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target.closest('[data-close]')){if(m.id==='objModal')clearHash();closeModal(m)}}));
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const p=$('#polModal'),o=$('#objModal');if(!p.hidden)closeModal(p);else if(!o.hidden){clearHash();closeModal(o)}else{closeF();closeMenu()}});
  addEventListener('hashchange',route);
  document.addEventListener('click',e=>{const b=e.target.closest('[data-policy]');if(!b)return;e.preventDefault();$('#polBody').innerHTML=policies()[b.dataset.policy];openModal($('#polModal'))});

  const key=uuid();
  $('#sellForm').onsubmit=async e=>{e.preventDefault();const f=e.target,err=$('#sellErr'),btn=$('#sellSubmit');
    if(!f.name.value.trim())return err.textContent='Укажите ваше имя.';
    if(f.phone.value.replace(/\D/g,'').length<10)return err.textContent='Укажите телефон, например +7 777 123 45 67.';
    if(f.year.value&&!/^(19[6-9]\d|20\d\d)$/.test(f.year.value.trim()))return err.textContent='Год выпуска — четыре цифры, например 2019.';
    if(!f.agree.checked)return err.textContent='Отметьте согласие на обработку персональных данных.';
    err.textContent='';btn.disabled=true;
    try{const r=await sendLead({kind:'seller',name:f.name.value.trim(),phone:f.phone.value.trim(),brand:f.brand.value.trim(),model:f.model.value.trim(),year:f.year.value.trim(),price:f.price.value.trim(),city:f.city.value,message:f.msg.value.trim(),consent:true,requestKey:key});
      $('#sellId').textContent=r.id;f.classList.add('sent');toast('Заявка отправлена')}
    catch(ex){err.textContent=`${ex.message} ${contactHint()}`;btn.disabled=false}};

  const root=document.documentElement;
  $('#themeBtn').onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';store.set('avto-theme',root.dataset.theme)};
  if(!store.get('avto-cookie',false))$('#cookie').hidden=false;
  $('#cookieOk').onclick=()=>{store.set('avto-cookie',true);$('#cookie').hidden=true};
}

async function init(){
  telegramMiniApp();let ok=false;
  try{let d=window.__AVTO_DATA__;if(!d){const r=await fetch('/data.json',{cache:'no-cache'});if(!r.ok)throw 0;d=await r.json()}SITE=d.site||{};L=d.listings||[];ok=true}
  catch(e){$('#cards').innerHTML='<div class="empty"><h3>Объявления не загрузились</h3><p>Обновите страницу.</p></div>'}
  applySite();bind();setFavCount();if(ok){update();route()}
}
init();
})();
