/* EDF Rewards Card | v0.2.0 | PeterBuch4 | unofficial */
(()=>{
const TAG='edf-rewards-card',TITLE='EDF Rewards',ICON='ϟ',DESC='Sunday Saver, Power Perks, booked free energy events and free electricity countdown.';
const FIELDS=[['sessions_entity','Free electricity session events','event'],['next_session_entity','Next free electricity session start','sensor'],['sunday_saver_entity','Sunday Saver start','sensor'],['free_energy_event_entity','Free energy event (optional)','sensor']];
const sourceName=s=>({sunday_saver:'Sunday Saver',power_perks:'Power Perks',football:'Football offer',football_et:'Football extra time',free_energy_event:'Free energy event'}[s]|| (s?words(s):'Free electricity'));
const parseWindow=(r,source)=>{const start=date(r?.start),end=date(r?.end);return start!==null&&end!==null&&end>start?{start,end,source:r?.source||source,code:r?.code}:null;};
const clean=(rows,source)=>Array.isArray(rows)?rows.map(r=>parseWindow(r,source)).filter(Boolean):[];
function combine(rows){
 const m=new Map();
 for(const r of rows){if(!r)continue;const k=r.start+'|'+r.end;if(!m.has(k)||!m.get(k).source&&r.source)m.set(k,r);}
 return [...m.values()].sort((a,b)=>a.start-b.start||a.end-b.end);
}
function totalHours(rows){
 let total=0,last=-Infinity;for(const r of combine(rows)){total+=Math.max(0,r.end-Math.max(r.start,last));last=Math.max(last,r.end);}return total/3600000;
}
const duration=n=>{const m=Math.max(0,Math.round(n/60000));const d=Math.floor(m/1440),hr=Math.floor(m%1440/60),min=m%60;return (d?d+'d ':'')+hr+'h'+(min?' '+min+'m':'');};
function build(h,c){
 const s=h.states||{},tz=h.config?.time_zone||'Europe/London',now=Date.now();
 const named=Object.keys(s).filter(k=>/^(?:sensor|event)\.(?:edf_energy|edfenergy_uk)_.*_(?:free_electricity_session_events|next_free_electricity_session_start|sunday_saver_start|free_energy_event)$/.test(k));
 const stem=k=>k?.replace(/^(?:sensor|event)\./,'').replace(/_(?:free_electricity_session_events|next_free_electricity_session_start|sunday_saver_start|free_energy_event)$/,'');
 const explicit=[c.sessions_entity,c.next_session_entity,c.sunday_saver_entity,c.free_energy_event_entity].filter(Boolean);
 const roots=[...new Set(explicit.length?explicit.map(stem):named.map(stem))];
 if(roots.length!==1)return notice(roots.length?'Choose entities for a single EDF account in the card editor.':'No EDF rewards entities found. Check eligibility, integration version or select entities manually.');
 const root=roots[0];
 const ev=c.sessions_entity?s[c.sessions_entity]:(s['event.'+root+'_free_electricity_session_events']||s['sensor.'+root+'_free_electricity_session_events']),next=s[c.next_session_entity||'sensor.'+root+'_next_free_electricity_session_start'],sun=s[c.sunday_saver_entity||'sensor.'+root+'_sunday_saver_start'],booking=s[c.free_energy_event_entity||'sensor.'+root+'_free_energy_event'];
 const usable=e=>!!e&&e.state!=='unavailable';
 const liveFeed=valid(ev)&&Array.isArray(ev.attributes?.events);
 const a=usable(next)?next.attributes||{}:{}, b=usable(sun)?sun.attributes||{}:{}, q=usable(booking)?booking.attributes||{}:{};
 const nextSlot=valid(next)?parseWindow({...a,start:a.start||next.state}):null;
 const sunSlot=valid(sun)&&b.has_event!==false&&b.is_enrolled!==false?parseWindow({...b,start:sun.state},'sunday_saver'):null;
 const bookSlot=valid(booking)&&String(q.booking_status).toUpperCase()==='BOOKED'?parseWindow({...q,start:q.start||booking.state},'free_energy_event'):null;
 const windows=combine([...clean(liveFeed?ev.attributes.events:[]),nextSlot,sunSlot,bookSlot]).filter(r=>r.end>now);
 const active=windows.filter(r=>r.start<=now),upcoming=windows.filter(r=>r.start>now);
 const chosen=active[0]||upcoming[0]||null;
 const stamp=(ms,opts)=>new Intl.DateTimeFormat('en-GB',{timeZone:tz,...opts}).format(ms);
 const clock=ms=>stamp(ms,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const day=ms=>stamp(ms,{weekday:'short',day:'numeric',month:'short'});
 const slotLabel=r=>day(r.start)+' · '+clock(r.start)+'–'+(day(r.end)!==day(r.start)?day(r.end)+' ':'')+clock(r.end);
 let out='<div class="hero"><div><div class="label">'+(active.length?'FREE ELECTRICITY NOW':chosen?'NEXT FREE ELECTRICITY SESSION':'FREE ELECTRICITY')+'</div><div class="big '+(chosen?'positive':'')+'">'+(chosen?duration(chosen.end-chosen.start)+' FREE':'—')+'</div></div><span class="pill '+(chosen?'positive':'')+'">'+(active.length?'Active now':chosen?'Scheduled':liveFeed?'No upcoming sessions':'No verified schedule')+'</span></div>';
 if(chosen){out+='<div class="metrics">'+metric('SESSION',sourceName(chosen.source),slotLabel(chosen))+metric(active.length?'TIME REMAINING':'STARTS IN',duration((active.length?chosen.end:chosen.start)-now))+'</div>';if(active.length){const pct=Math.max(0,Math.min(100,(now-chosen.start)/(chosen.end-chosen.start)*100));out+='<div class="barrow"><div class="track"><div class="fill" style="width:'+pct+'%;background:var(--green)"></div></div></div>';}}
 if(windows.length){const groups=[...new Set(windows.map(r=>sourceName(r.source)))];out+='<div class="section"><h3>Current and upcoming sessions</h3>'+groups.map(g=>'<div class="session-group"><div class="group-title">'+esc(g)+'</div>'+windows.filter(r=>sourceName(r.source)===g).map(r=>line(r.start<=now?'Active now':'Scheduled',slotLabel(r)+' · '+duration(r.end-r.start))).join('')+'</div>').join('')+'</div>';}
 if(usable(sun)){out+='<div class="section"><h3>Sunday Saver</h3>'+'<div class="line"><span>Enrolment</span><b class="'+(b.is_enrolled===true?'pill positive':'')+'">'+(b.is_enrolled===true?'Enrolled':b.is_enrolled===false?'Not enrolled':'Unknown')+'</b></div>'+line('Next window',sunSlot&&sunSlot.end>now?slotLabel(sunSlot):b.has_event===false?'Not scheduled':'Not available')+'</div>';}
 if(usable(booking)&&(q.active===true||bookSlot&&bookSlot.end>now)){out+='<div class="section"><h3>'+esc(q.title||'Free energy event')+'</h3>'+line('Booking',q.booking_status?words(q.booking_status):'Not reported')+(bookSlot?line('Booked slot',slotLabel(bookSlot)):'')+(q.change_deadline?line('Change deadline',q.change_deadline):'')+(Array.isArray(q.slots)&&!bookSlot?q.slots.map(slot=>line(slot.day_label||slot.date||'Slot',String(slot.start_time||'')+'–'+String(slot.end_time||'')+(slot.status?' · '+words(slot.status):''))).join(''):'')+'</div>';}
 const mergedHistory=liveFeed&&Array.isArray(ev.attributes.free_electricity_windows);
 const hasHistory=mergedHistory||usable(sun)&&Array.isArray(b.sunday_saver_windows);
 if(hasHistory){const rows=combine(mergedHistory?clean(ev.attributes.free_electricity_windows):clean(b.sunday_saver_windows,'sunday_saver')).filter(r=>r.end<=now&&r.start>=now-60*86400000);out+='<div class="metrics">'+metric(mergedHistory?'FREE HOURS · 60 DAYS':'SUNDAY SAVER · 60 DAYS',totalHours(rows).toFixed(1)+'h','Recorded past windows')+metric('RECORDED SESSIONS',String(rows.length),'Not actual energy used')+'</div>';}
 if(!liveFeed)out+=notice('Full session feed unavailable; only individual verified windows are shown.');
 return out+'<a class="rewards-link" href="https://www.edfenergy.com/myaccount/login2" target="_blank" rel="noopener noreferrer">View EDF Rewards <span aria-hidden="true">↗</span></a>'+notice('Check eligibility and booking terms in EDF MyAccount.');
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v===null||v===undefined||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
const valid=e=>!!e&&!['unknown','unavailable','none',''].includes(String(e.state).toLowerCase());
const money=n=>n===null?'—':(n<0?'−':'')+'£'+Math.abs(n).toFixed(2);
const value=e=>valid(e)?num(e.state):null;
const date=v=>{if(!v)return null;const n=Date.parse(v);return Number.isFinite(n)?n:null;};
const fmt=(v,zone='Europe/London')=>{const n=typeof v==='number'?v:date(v);return n===null?'—':new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:zone}).format(n);};
const words=v=>String(v??'').replaceAll('_',' ').toLowerCase().replace(/^./,m=>m.toUpperCase());
const metric=(label,v,sub='')=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(v)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>';
const line=(label,v)=>'<div class="line"><span>'+esc(label)+'</span><b>'+esc(v)+'</b></div>';
const notice=v=>'<div class="notice">'+esc(v)+'</div>';
const css='<style>:host{display:block;min-width:0;--orange:#f48639;--blue:#427fc9;--green:#27ae92}*{box-sizing:border-box}ha-card{display:block;padding:16px;overflow:hidden;color:var(--primary-text-color,#ebf2f9);background:var(--ha-card-background,var(--card-background-color,#172235));border-radius:var(--ha-card-border-radius,16px)}header{display:flex;align-items:center;gap:10px;font-weight:700;font-size:18px;margin-bottom:12px;color:var(--orange)}.badge{background:var(--orange);color:#172235;border-radius:10px;width:34px;height:34px;display:grid;place-items:center;flex-shrink:0;font-size:20px}.hero{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.label,.metric span{font-size:11px;letter-spacing:.4px;font-weight:650;color:var(--secondary-text-color,#aab9cb)}.big{font-size:36px;font-weight:750;line-height:1.2;letter-spacing:-1px}.positive{color:var(--green)}.negative{color:#ef6868}.pill.positive{color:var(--green);background:rgba(39,174,146,.14)}.pill.negative{color:#ef6868;background:rgba(230,108,112,.14)}.pill{font-size:11px;font-weight:650;padding:6px 9px;background:rgba(127,127,127,.13);border-radius:20px}.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:11px}.metric{border:1px solid var(--divider-color,#ffffff20);border-radius:10px;background:rgba(127,127,127,.045);min-width:0;padding:10px}.metric strong{display:block;font-size:19px;margin-top:5px;overflow-wrap:anywhere}.metric small{display:block;font-size:11px;color:var(--secondary-text-color,#aab9cb);margin-top:3px;overflow-wrap:anywhere}.section{margin-top:12px}.section h3{font-size:14px;margin:0 0 6px;color:var(--orange)}.line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--divider-color,#ffffff20);font-size:12px}.line span{color:var(--secondary-text-color,#aab9cb)}.line b{text-align:right;overflow-wrap:anywhere}.notice{font-size:11px;line-height:1.5;color:var(--secondary-text-color,#aab9cb);margin-top:8px}.barrow{margin-top:10px}.barlabel{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px}.track{height:10px;background:rgba(127,127,127,.14);border-radius:8px;overflow:hidden}.fill{height:100%;border-radius:8px;background:var(--blue)}.fill.alt{background:var(--orange)}.session-group{margin-top:8px}.group-title{font-size:12px;font-weight:700;color:var(--blue)}.rewards-link{display:flex;justify-content:space-between;align-items:center;margin-top:12px;border-radius:8px;padding:10px 12px;background:rgba(244,134,57,.12);color:var(--orange);border:1px solid rgba(244,134,57,.35);text-decoration:none;font-weight:700;font-size:13px}.rewards-link:focus-visible{outline:2px solid var(--orange)}@media(max-width:340px){ha-card{padding:12px}.big{font-size:30px}.metric strong{font-size:16px}}</style>';
class Base extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});}
 setConfig(c){this.cfg={...c};this.render();}
 set hass(h){this.h=h;this.render();}
 connectedCallback(){this.render();if(!this.timer)this.timer=setInterval(()=>this.render(),30000);}
 disconnectedCallback(){clearInterval(this.timer);this.timer=null;}
 getCardSize(){return 6;}
 getGridOptions(){return {columns:12,rows:5,min_columns:6,min_rows:4};}
 render(){if(!this.h||!this.cfg)return;const m=css+'<ha-card><header><span class="badge">'+ICON+'</span>'+esc(this.cfg.title||TITLE)+'</header>'+build(this.h,this.cfg)+'</ha-card>';if(m!==this.last){this.last=m;this.shadowRoot.innerHTML=m;}}
 static getStubConfig(){return {title:TITLE};}
 static getConfigElement(){return document.createElement(TAG+'-editor');}
}
class Editor extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});}
 setConfig(c){this.cfg={...c};this.render();}
 set hass(h){this.h=h;if(!this.shadowRoot.firstChild)this.render();}
 render(){if(!this.h||!this.cfg)return;const states=this.h.states||{};
 const fields=[['title','Card title','text'],...FIELDS];
 const html=fields.map(([key,label,kind])=>{const v=this.cfg[key]??(key==='title'?TITLE:'');if(kind==='sensor'||kind==='event'){const options=Object.keys(states).filter(k=>k.startsWith(kind+'.')||(kind==='event'&&k.startsWith('sensor.')&&Array.isArray(states[k].attributes?.events))).sort();return '<label>'+esc(label)+'<select data-key="'+key+'"><option value="">Automatic / not selected</option>'+[...new Set([...options,...(v?[v]:[])])].map(k=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>';}return '<label>'+esc(label)+'<input data-key="'+key+'" type="'+(kind==='number'?'number':'text')+'" '+(kind==='number'?'step="any"':'')+' value="'+esc(v)+'"></label>';}).join('');
 this.shadowRoot.innerHTML='<style>label{display:block;margin:12px 0;font-size:13px}input,select{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:9px;border-radius:5px;border:1px solid var(--divider-color,#888);background:var(--card-background-color,#fff);color:var(--primary-text-color,#222)}</style>'+html;
 this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.addEventListener('change',()=>{const c={...this.cfg};if(el.value==='')delete c[el.dataset.key];else c[el.dataset.key]=el.type==='number'?Number(el.value):el.value;this.cfg=c;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:c},bubbles:true,composed:true}));}));}
}
if(!customElements.get(TAG))customElements.define(TAG,Base);
if(!customElements.get(TAG+'-editor'))customElements.define(TAG+'-editor',Editor);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type===TAG))window.customCards.push({type:TAG,name:TITLE,description:DESC,preview:false});

})();
