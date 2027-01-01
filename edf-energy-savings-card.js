/* EDF Savings Card | v0.3.2 | PeterBuch4 | unofficial */
(()=>{
const TAG='edf-energy-savings-card',TITLE='EDF Energy Savings',ICON='↘',DESC='Compare the latest available electricity day with a flat-rate baseline or EDF tariff comparison.';
const FIELDS=[['actual_cost_entity','Actual daily cost entity','sensor'],['consumption_entity','Daily electricity consumption entity','sensor'],['comparison_entity','EDF comparison cost entity (optional)','sensor'],['baseline_name','Alternative tariff name','text'],['baseline_rate_p','Flat comparison rate (p/kWh)','number'],['baseline_standing_p','Comparison standing charge (p/day)','number'],['monthly_savings_entity','Verified month-to-date savings entity (optional, £)','sensor'],['annual_savings_entity','Verified year-to-date savings entity (optional, £)','sensor']];
const bounds=e=>{const a=e?.attributes?.charges;if(!Array.isArray(a)||!a.length)return null;const items=a.map(x=>[date(x.start),date(x.end)]);if(items.some(([x,y])=>x===null||y===null||x>=y))return null;items.sort((a,b)=>a[0]-b[0]);if(items.some((x,i)=>i>0&&x[0]!==items[i-1][1]))return null;return [items[0][0],items.at(-1)[1]];};
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
function build(h,c){
 const s=h.states||{},tz=h.config?.time_zone||'Europe/London';
 const matches=Object.keys(s).filter(k=>/^sensor\.(?:edf_energy|edfenergy_uk)_electricity_.*_previous_accumulative_cost$/.test(k)&&!k.includes('_export_')&&s[k].attributes?.is_export!==true);
 const id=c.actual_cost_entity||(matches.length===1?matches[0]:'');
 if(!id)return notice(matches.length>1?'Select your electricity import cost entity in the settings.':'No EDF daily import cost found. Install EDF Energy (UK) or select an entity.');
 const actual=s[id],base=id.replace(/_previous_accumulative_cost$/,'');
 const usage=s[c.consumption_entity||base+'_previous_accumulative_consumption'];
 const a=value(actual), k=value(usage), ab=bounds(actual), ub=bounds(usage);
 let other=null, why='', name=c.baseline_name|| (c.comparison_entity?'Alternative EDF tariff':'Flat-rate alternative');
 if(a===null||!ab)why='Waiting for a valid complete-day electricity cost.';
 else if(c.comparison_entity){
   const compare=s[c.comparison_entity], cb=bounds(compare);
   if(value(compare)===null)why='Comparison entity not available.';
   else if(!c.comparison_entity.startsWith(id+'_')||!same(ab,cb))why='Comparison day or meter could not be verified. Select a same-meter comparison with matching interval data, or enter a flat baseline.';
   else other=value(compare);
 }else{
   const rate=num(c.baseline_rate_p), sc=num(c.baseline_standing_p);
   if(rate===null||sc===null||rate<0||sc<0)why='Enter both a comparison unit rate and a daily standing charge in the card settings.';
   else if(k===null||k<0||!same(ab,ub))why='Waiting for consumption data matching the reported cost day.';
   else other=k*rate/100+sc/100;
 }
 const saving=a===null||other===null?null:other-a, pct=saving!==null&&other>0?saving/other*100:null;
 let out='<div class="hero"><div><div class="label">LATEST REPORTED DAY SAVINGS</div><div class="big '+(saving===null?'':saving>=0?'positive':'negative')+'">'+money(saving)+'</div></div><span class="pill '+(saving===null||saving===0?'':saving>0?'positive':'negative')+'">'+(saving===null?'Not calculated':saving<0?'Costs more':pct===null?'Savings':pct.toFixed(1)+'% less')+'</span></div>';
 if(ab){
   const calendar=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'numeric',day:'numeric'});
   const day=t=>{const [d,m,y]=calendar.format(t).split('/').map(Number);return Date.UTC(y,m-1,d);};
   const age=(day(Date.now())-day(ab[1]-1))/86400000;
   if(age>=3)out='<div role="status" style="padding:10px;margin-bottom:10px;border-radius:8px;color:#fff;background:'+(age>=7?'#96232b':'#805000')+'"><strong>⚠ '+(age>=7?'Outdated':'Delayed')+' data</strong> · Latest consumption was '+age+' days ago.</div>'+out;
 }
 out+=notice(ab?'Consumption date: '+fmt(ab[0],tz)+(fmt(ab[1]-1,tz)!==fmt(ab[0],tz)?' – '+fmt(ab[1]-1,tz):''):'Consumption date unavailable');
 out+='<div class="metrics">'+metric('ACTUAL EDF COST',money(a),'Standing charge included')+metric(name,money(other),c.comparison_entity?'Comparison sensor':'Flat-rate estimate')+'</div>';
 if(a!==null&&other!==null){const max=Math.max(a,other,0.01);const bar=(n,label,cls)=>'<div class="barrow"><div class="barlabel"><span>'+esc(label)+'</span><b>'+money(n)+'</b></div><div class="track"><div class="fill '+cls+'" style="width:'+Math.max(0,Math.min(100,n/max*100))+'%"></div></div></div>';out+='<div class="section"><h3>Cost comparison</h3>'+bar(a,'Actual EDF cost','')+bar(other,name,'alt')+'</div>';}
 if(k!==null&&same(ab,ub))out+='<div class="section">'+line('Grid electricity used',k.toFixed(2)+' kWh')+'</div>';
 if(c.monthly_savings_entity||c.annual_savings_entity)out+='<div class="metrics">'+(c.monthly_savings_entity?metric('MONTH TO DATE',money(value(s[c.monthly_savings_entity])),'Configured savings entity'):'')+(c.annual_savings_entity?metric('YEAR TO DATE',money(value(s[c.annual_savings_entity])),'Configured savings entity'):'')+'</div>';
 if(why)out+=notice(why);
 return out+notice('Latest reported EDF import data · Includes standing charges; excludes export.');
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
const css='<style>:host{display:block;min-width:0;--orange:#f48639;--blue:#427fc9;--green:#27ae92}*{box-sizing:border-box}ha-card{display:block;padding:16px;overflow:hidden;color:var(--primary-text-color,#ebf2f9);background:var(--ha-card-background,var(--card-background-color,#172235));border-radius:var(--ha-card-border-radius,16px)}header{display:flex;align-items:center;gap:10px;font-weight:700;font-size:18px;margin-bottom:12px;color:var(--orange)}.badge{background:var(--orange);color:#172235;border-radius:10px;width:34px;height:34px;display:grid;place-items:center;flex-shrink:0;font-size:20px}.hero{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.label,.metric span{font-size:11px;letter-spacing:.4px;font-weight:650;color:var(--secondary-text-color,#aab9cb)}.big{font-size:36px;font-weight:750;line-height:1.2;letter-spacing:-1px}.positive{color:var(--green)}.negative{color:#ef6868}.pill.positive{color:var(--green);background:rgba(39,174,146,.14)}.pill.negative{color:#ef6868;background:rgba(230,108,112,.14)}.pill{font-size:11px;font-weight:650;padding:6px 9px;background:rgba(127,127,127,.13);border-radius:20px}.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:11px}.metric{border:1px solid var(--divider-color,#ffffff20);border-radius:10px;background:rgba(127,127,127,.045);min-width:0;padding:10px}.metric strong{display:block;font-size:19px;margin-top:5px;overflow-wrap:anywhere}.metric small{display:block;font-size:11px;color:var(--secondary-text-color,#aab9cb);margin-top:3px;overflow-wrap:anywhere}.section{margin-top:12px}.section h3{font-size:14px;margin:0 0 6px;color:var(--orange)}.line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--divider-color,#ffffff20);font-size:12px}.line span{color:var(--secondary-text-color,#aab9cb)}.line b{text-align:right;overflow-wrap:anywhere}.notice{font-size:11px;line-height:1.5;color:var(--secondary-text-color,#aab9cb);margin-top:8px}.barrow{margin-top:10px}.barlabel{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px}.track{height:10px;background:rgba(127,127,127,.14);border-radius:8px;overflow:hidden}.fill{height:100%;border-radius:8px;background:var(--blue)}.fill.alt{background:var(--orange)}@media(max-width:340px){ha-card{padding:12px}.big{font-size:30px}.metric strong{font-size:16px}}</style>';
class Base extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});}
 setConfig(c){this.cfg={...c};this.render();}
 set hass(h){this.h=h;this.render();}
 getCardSize(){return 5;}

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
 const html=fields.map(([key,label,kind])=>{const v=this.cfg[key]??(key==='title'?TITLE:'');if(kind==='sensor'){const options=Object.keys(states).filter(k=>k.startsWith('sensor.')).sort();return '<label>'+esc(label)+'<select data-key="'+key+'"><option value="">Automatic / not selected</option>'+[...new Set([...options,...(v?[v]:[])])].map(k=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>';}return '<label>'+esc(label)+'<input data-key="'+key+'" type="'+(kind==='number'?'number':'text')+'" '+(kind==='number'?'step="any"':'')+' value="'+esc(v)+'"></label>';}).join('');
 this.shadowRoot.innerHTML='<style>label{display:block;margin:12px 0;font-size:13px}input,select{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:9px;border-radius:5px;border:1px solid var(--divider-color,#888);background:var(--card-background-color,#fff);color:var(--primary-text-color,#222)}</style>'+html;
 this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.addEventListener('change',()=>{const c={...this.cfg};if(el.value==='')delete c[el.dataset.key];else c[el.dataset.key]=el.type==='number'?Number(el.value):el.value;this.cfg=c;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:c},bubbles:true,composed:true}));}));}
}
if(!customElements.get(TAG))customElements.define(TAG,Base);
if(!customElements.get(TAG+'-editor'))customElements.define(TAG+'-editor',Editor);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type===TAG))window.customCards.push({type:TAG,name:TITLE,description:DESC,preview:false});

})();
