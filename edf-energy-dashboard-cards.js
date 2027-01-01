/* EDF Energy Dashboard Cards | v0.3.2 | PeterBuch4 */
/* EDF Tariff & EV Card | v0.2.0 | PeterBuch4 | unofficial */
(() => {
  const TAG = 'edf-tariff-ev-card';
  const PREFIX = /^sensor\.(?:edf_energy|edfenergy_uk)_electricity_.*_current_rate$/;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = v => v === null || v === undefined || String(v).trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  const date = v => { const n = v == null ? NaN : Date.parse(v); return Number.isFinite(n) ? n : null; };
  const valid = e => e && !['unknown','unavailable'].includes(e.state);
  const price = n => n === null ? '—' : (n*100).toFixed(2)+'p';
  const pick = states => Object.keys(states).filter(k => PREFIX.test(k) && !/_export_current_rate$/.test(k) && states[k].attributes?.is_export !== true);
  function cardData(hass, cfg, now = Date.now()) {
    const states = hass?.states || {};
    const candidates = pick(states);
    const key = cfg.current_rate_entity || (candidates.length === 1 ? candidates[0] : '');
    if (!key) return {error: candidates.length > 1 ? 'Choose your electricity import rate entity in the card settings.' : 'No EDF electricity import rate found. Install the supported EDF integration or select an entity in the card settings.'};
    const current = states[key];
    const base = key.replace(/^sensor\./,'').replace(/_current_rate$/,'');
    const get = (cfgKey, fallback) => states[cfg[cfgKey] || fallback];
    const next = get('next_rate_entity', 'sensor.'+base+'_next_rate');
    const off = get('off_peak_entity','binary_sensor.'+base+'_off_peak');
    const today = get('today_rates_entity','event.'+base+'_current_day_rates');
    const tomorrow = get('tomorrow_rates_entity','event.'+base+'_next_day_rates');
    const slots = entity => valid(entity) && Array.isArray(entity.attributes?.rates) ? entity.attributes.rates.map(r => ({start:date(r.start),end:date(r.end),rate:num(r.value_inc_vat),smart:r.is_intelligent_adjusted===true})).filter(r => r.start!==null && r.end!==null && r.end>r.start && r.rate!==null).sort((a,b)=>a.start-b.start) : [];
    const todaySlots=slots(today), tomorrowSlots=slots(tomorrow);
    const standard=todaySlots.filter(r=>!r.smart);
    const all=standard.length?standard:todaySlots;
    const min=num(current?.attributes?.current_day_min_rate) ?? (all.length?Math.min(...all.map(r=>r.rate)):null);
    const max=num(current?.attributes?.current_day_max_rate) ?? (all.length?Math.max(...all.map(r=>r.rate)):null);
    const actual=valid(current)?num(current.state):null;
    const adjusted=current?.attributes?.is_intelligent_adjusted===true;
    const flat=min!==null && min===max;
    const offOn=valid(off)&&off.state==='on';
    const status=actual===null?'Rate unavailable': adjusted?'Smart charging rate':flat?'Single rate':offOn?'Off-peak':valid(off)&&off.state==='off'?'Peak / standard':min!==null&&actual===min?'Lowest rate':'Current rate';
    const change=valid(next)?date(next.attributes?.start):null;
    const nextOff=date(off?.attributes?.next_start);
    const currentEnd=date(off?.attributes?.current_end);
    const dispatch=get('dispatch_entity','');
    return {key, actual, min,max,flat,status,adjusted,offOn,change,nextValue:valid(next)?num(next.state):null,nextOff:valid(off)&&nextOff>now?nextOff:null,currentEnd:valid(off)&&currentEnd>now?currentEnd:null,todaySlots,tomorrowSlots,tariff:current?.attributes?.tariff || today?.attributes?.tariff_code || '',smart:valid(dispatch)&&Array.isArray(dispatch.attributes?.planned_dispatches)?dispatch.attributes.planned_dispatches.map(r=>({start:date(r.start),end:date(r.end),source:r.source})).filter(r=>r.start!==null&&r.end!==null&&r.end>now&&r.end>r.start).sort((a,b)=>a.start-b.start):[],tz:hass?.config?.time_zone || 'Europe/London',now};
  }
  class EdfTariffEvCard extends HTMLElement {
    constructor(){ super(); this.attachShadow({mode:'open'}); this._day='today'; }
    setConfig(config){this._config={...config};this.render();}
    set hass(hass){this._hass=hass;this.render();}
    getCardSize(){return 5;}
    getGridOptions(){return {columns:12,rows:5,min_columns:6,min_rows:4};}
    connectedCallback(){this.render();this._timer=setInterval(()=>this.render(),30000);}
    disconnectedCallback(){clearInterval(this._timer);}
    static getStubConfig(){return {title:'EDF Tariff & EV'};}
    static getConfigElement(){return document.createElement(TAG+'-editor');}
    render(){
      if(!this._config||!this._hass)return;
      const d=cardData(this._hass,this._config);
      const fmt=(t,opts={hour:'2-digit',minute:'2-digit',hourCycle:'h23'})=>t===null?'—':new Intl.DateTimeFormat('en-GB',{timeZone:d.tz||'Europe/London',...opts}).format(t);
      const countdown=t=>{if(t===null||t<=d.now)return '—';const m=Math.ceil((t-d.now)/60000);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m';};
      const title=esc(this._config.title||'EDF Tariff & EV');
      const rateSlots=this._day==='tomorrow'?d.tomorrowSlots:d.todaySlots;
      const timeline=()=>{
        if(!rateSlots?.length)return '<div class="empty">Tariff schedule not available.</div>';
        const first=rateSlots[0].start,last=Math.max(...rateSlots.map(r=>r.end)),span=last-first;
        if(span<=0)return '';
        const merged=[];
        for(const r of rateSlots){const p=merged.at(-1);if(p&&p.end===r.start&&p.rate===r.rate&&p.smart===r.smart)p.end=r.end;else merged.push({...r});}
        const lo=Math.min(...rateSlots.map(r=>r.rate)),hi=Math.max(...rateSlots.map(r=>r.rate));
        const blocks=merged.map(r=>{const type=r.smart?'smart':lo===hi?'flat':r.rate===lo?'cheap':r.rate===hi?'peak':'middle';return '<div class="slot '+type+'" style="left:'+((r.start-first)/span*100)+'%;width:'+((r.end-r.start)/span*100)+'%" title="'+esc(fmt(r.start)+'–'+fmt(r.end)+' · '+price(r.rate)+(r.smart?' · conditional smart charging':''))+'"></div>';}).join('');
        const marker=d.now>=first&&d.now<last?'<i class="marker" style="left:'+((d.now-first)/span*100)+'%" title="Now"></i>':'';
        const labels=Array.from({length:5},(_,i)=>fmt(first+span*i/4)).map(v=>'<span>'+esc(v)+'</span>').join('');
        const detail=merged.map(r=>'<span class="detail"><i class="dot '+(r.smart?'smart':lo===hi?'flat':r.rate===lo?'cheap':r.rate===hi?'peak':'middle')+'"></i>'+esc(fmt(r.start)+'–'+fmt(r.end))+' <b>'+price(r.rate)+'</b></span>').join('');
        return '<div class="track">'+blocks+marker+'</div><div class="axis">'+labels+'</div><div class="details">'+detail+'</div>'+ (lo!==hi?'<div class="legend"><span><i class="dot cheap"></i> Lowest rate</span><span><i class="dot peak"></i> Highest rate</span>'+(merged.some(r=>r.smart)?'<span><i class="dot smart"></i> Smart rate</span>':'')+'</div>':'');
      };
      const content=d.error?'<div class="empty">'+esc(d.error)+'</div>':
      '<div class="hero"><div><div class="label">CURRENT ELECTRICITY RATE</div><div class="big '+(d.actual===null||d.flat?'':d.adjusted?'smart-rate':d.offOn||d.actual===d.min?'low':d.actual===d.max?'high':'')+'">'+price(d.actual)+'<small>/kWh</small></div></div><span class="status '+(d.adjusted?'conditional':d.offOn?'green':'')+'">'+esc(d.status)+'</span></div>'+
      '<div class="metrics"><div><span>'+ (d.flat?'DAY RATE':'LOWEST TODAY')+'</span><strong class="low">'+price(d.min)+'</strong></div><div><span>'+(d.flat?'TARIFF TYPE':'HIGHEST TODAY')+'</span><strong>'+(d.flat?'Single rate':price(d.max))+'</strong></div><div><span>NEXT RATE</span><strong class="'+(d.nextValue!==null&&d.actual!==null&&d.nextValue<d.actual?'low':'')+'">'+price(d.nextValue)+'</strong><small>'+(d.change && d.change>d.now?esc(fmt(d.change)):'No change shown')+'</small></div></div>'+
      (d.adjusted?'<div class="notice">Smart-charging price may depend on your EV actually charging. Check your supplier terms.</div>':'')+
      '<div class="section"><div class="section-head"><b class="section-title">Tariff timeline</b><div class="tabs"><button data-day="today" aria-pressed="'+(this._day==='today')+'">Today</button><button data-day="tomorrow" aria-pressed="'+(this._day==='tomorrow')+'">Tomorrow</button></div></div>'+timeline()+'</div>'+
      '<div class="window"><div><span class="label">'+(d.offOn?'OFF-PEAK PERIOD ENDS':'NEXT OFF-PEAK STARTS')+'</span><strong>'+fmt(d.offOn?d.currentEnd:d.nextOff)+'</strong></div><div class="remaining">'+countdown(d.offOn?d.currentEnd:d.nextOff)+'</div></div>'+
      (d.smart.length?'<div class="section"><b>Planned EV dispatches</b><div class="details">'+d.smart.map(s=>'<span class="detail">'+esc(fmt(s.start,{weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' – '+fmt(s.end)+' · '+(s.source||'Planned'))+'</span>').join('')+'</div><div class="notice">Dispatches are not proof of charging or a guaranteed cheap rate.</div></div>':'')+
      (d.tariff?'<div class="foot" title="'+esc(d.tariff)+'">'+esc(/^DEMO/i.test(d.tariff)?d.tariff:/GOELEC/i.test(d.tariff)?'GoElectric':d.tariff)+'</div>':'');
      const markup='<style>:host{display:block;min-width:0;--navy:#173b70;--orange:#f48639;--teal:#27ae92;}*{box-sizing:border-box}ha-card{display:block;overflow:hidden;padding:16px;color:var(--primary-text-color,#eaf0f7);background:var(--ha-card-background,var(--card-background-color,#172235));border-radius:var(--ha-card-border-radius,16px)}header{display:flex;align-items:center;gap:10px;margin-bottom:14px;font-weight:700;font-size:18px;color:var(--orange)}.bolt{height:34px;width:34px;display:grid;place-items:center;border-radius:10px;background:#f48639;color:#172235;font-size:22px;flex-shrink:0}.hero{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.label,.metrics span{font-size:10px;font-weight:700;letter-spacing:.55px;color:var(--secondary-text-color,#aab9cb)}.big{font-size:36px;font-weight:750;line-height:1.18;letter-spacing:-1.3px}.big small{font-size:13px;color:var(--secondary-text-color,#aab9cb);letter-spacing:0;font-weight:400;margin-left:4px}.status{font-size:11px;font-weight:700;padding:6px 9px;border-radius:20px;background:#f4863928;color:#ed863b}.status.green{background:#27ae9225;color:#27ae92}.status.conditional{background:#4989df25;color:#65a4fa}.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:14px}.metrics>div,.window{border:1px solid var(--divider-color,#ffffff16);border-radius:10px;padding:10px;min-width:0;background:rgba(127,127,127,.045)}.metrics strong{display:block;font-size:18px;margin-top:4px;white-space:nowrap}.metrics small{display:block;font-size:10px;color:var(--secondary-text-color,#aab9cb)}.low{color:#27ae92}.high{color:var(--orange)}.smart-rate{color:#65a4fa}.section{margin-top:14px}.section-title{color:var(--orange)}.section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:11px}.tabs{display:flex;background:rgba(127,127,127,.13);padding:3px;border-radius:8px;gap:2px}button{font:inherit;border:0;background:transparent;color:var(--secondary-text-color,#aab9cb);padding:5px 9px;border-radius:6px;font-size:11px;cursor:pointer}button[aria-pressed=true]{background:#24528d;color:white}.track{height:26px;border-radius:7px;overflow:hidden;position:relative;background:rgba(127,127,127,.18)}.slot{position:absolute;height:100%;top:0}.cheap{background:#27ae92}.peak{background:#f48639}.flat{background:#3f78c3}.middle{background:#8099bb}.smart{background:repeating-linear-gradient(135deg,#59a4f0,#59a4f0 5px,#24528d 5px,#24528d 10px)}.marker{position:absolute;top:0;height:100%;width:3px;background:white;box-shadow:0 0 4px #000}.legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;font-size:10px;color:var(--secondary-text-color,#aab9cb)}.legend span{display:flex;align-items:center;gap:4px}.axis{display:flex;justify-content:space-between;font-size:10px;color:var(--secondary-text-color,#aab9cb);margin-top:5px}.details{display:flex;flex-wrap:wrap;gap:8px 11px;margin-top:9px}.detail{font-size:10px;color:var(--secondary-text-color,#aab9cb);display:inline-flex;align-items:center;gap:4px}.detail b{color:var(--primary-text-color,#eaf0f7)}.dot{display:inline-block;width:7px;height:7px;border-radius:50%}.window{display:flex;justify-content:space-between;align-items:center;margin-top:15px}.window strong{display:block;font-size:20px;margin-top:3px}.remaining{font-size:18px;color:var(--teal);font-weight:750;white-space:nowrap}.notice,.empty{margin-top:10px;color:var(--secondary-text-color,#aab9cb);font-size:12px;line-height:1.45}.foot{margin-top:12px;color:var(--secondary-text-color,#aab9cb);font-size:10px;overflow-wrap:anywhere}@media(max-width:340px){ha-card{padding:12px}.metrics strong{font-size:15px}.metrics>div{padding:7px}.metrics span{font-size:9px}}</style><ha-card><header><span class="bolt">ϟ</span>'+title+'</header>'+content+'</ha-card>';
      if(this._lastMarkup===markup)return;
      this._lastMarkup=markup;this.shadowRoot.innerHTML=markup;
      this.shadowRoot.querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>{this._day=b.dataset.day;this.render();}));
    }
  }
  class Editor extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});}
    setConfig(c){this._cfg={...c};this.render();}
    set hass(h){this._hass=h;if(!this.shadowRoot.firstChild)this.render();}
    render(){if(!this._cfg||!this._hass)return;
      const opts=(domain)=>Object.keys(this._hass.states||{}).filter(k=>k.startsWith(domain+'.')||(domain==='event'&&k.startsWith('sensor.')&&Array.isArray(this._hass.states[k].attributes?.rates))).sort();
      const fields=[['current_rate_entity','Electricity current rate','sensor'],['next_rate_entity','Next rate (optional)','sensor'],['off_peak_entity','Off-peak status (optional)','binary_sensor'],['today_rates_entity','Today rates (optional)','event'],['tomorrow_rates_entity','Tomorrow rates (optional)','event'],['dispatch_entity','Smart charging dispatch (optional)','binary_sensor']];
      this.shadowRoot.innerHTML='<style>:host{display:block}label{display:block;margin:12px 0;font:inherit}select,input{display:block;width:100%;margin-top:5px;padding:9px;border:1px solid var(--divider-color,#888);border-radius:5px;background:var(--card-background-color,#fff);color:var(--primary-text-color,#222);box-sizing:border-box}</style><label>Card title<input data-key="title" value="'+esc(this._cfg.title||'EDF Tariff & EV')+'"></label>'+fields.map(([key,label,domain])=>'<label>'+label+'<select data-key="'+key+'"><option value="">'+(key==='dispatch_entity'?'None':'Automatic')+'</option>'+[...new Set([...opts(domain),...(this._cfg[key]?[this._cfg[key]]:[])])].map(k=>'<option value="'+esc(k)+'" '+(k===this._cfg[key]?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>').join('');
      this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.addEventListener('change',()=>{const next={...this._cfg};if(el.value)next[el.dataset.key]=el.value;else delete next[el.dataset.key];this._cfg=next;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:next},bubbles:true,composed:true}));}));
    }
  }
  if(!customElements.get(TAG))customElements.define(TAG,EdfTariffEvCard);
  if(!customElements.get(TAG+'-editor'))customElements.define(TAG+'-editor',Editor);
  window.customCards=window.customCards||[];
  if(!window.customCards.some(c=>c.type===TAG))window.customCards.push({type:TAG,name:'EDF Tariff & EV',description:'EDF electricity rates, tariff timeline and optional smart charging.',preview:false});
})();

;
/* EDF Account Card | v0.2.0 | PeterBuch4 | unofficial */
(()=>{
const TAG='edf-energy-account-card', TITLE='EDF Energy Account', ICON='£', DESC='Balance, bills, payments and refund information.';
const FIELDS=[['balance_entity','Account balance entity','sensor'],['bill_entity','Last bill entity','sensor'],['payment_entity','Next payment entity','sensor'],['refund_entity','Refund status entity','sensor'],['show_payment_schedule','Show payment schedule','boolean'],['show_refunds','Show refund information','boolean']];
function build(h,c){
 const s=h.states||{},tz=h.config?.time_zone||'Europe/London';
 const matches=Object.keys(s).filter(k=>/^sensor\.(?:edf_energy|edfenergy_uk)_.*_account_balance$/.test(k));
 const id=c.balance_entity||(matches.length===1?matches[0]:'');
 if(!id)return notice(matches.length>1?'Select the account balance entity for the account you want to display.':'No EDF account balance entity found. Check integration version or select the entity manually.');
 const base=id.replace(/_account_balance$/,'');
 const b=s[id],bill=s[c.bill_entity||base+'_last_bill_amount'],pay=s[c.payment_entity||base+'_next_payment_amount'],refund=s[c.refund_entity||base+'_refund_status'];
 const balance=value(b), amount=value(bill), p=value(pay), variable=pay?.attributes?.is_variable===true;
 const status=balance===null?'Unavailable':balance>0?'In credit':balance<0?'Amount owed':'Balanced';
 const pa=pay?.attributes||{},ba=bill?.attributes||{},ra=refund?.attributes||{};
 let out='<div class="hero"><div><div class="label">ACCOUNT BALANCE</div><div class="big '+(balance===null?'':balance>0?'positive':balance<0?'negative':'')+'">'+money(balance===null?null:Math.abs(balance))+'</div></div><span class="pill '+(balance===null||balance===0?'':balance>0?'positive':'negative')+'">'+status+'</span></div>';
 out+='<div class="metrics">'+metric('LAST BILL',money(amount),valid(bill)&&ba.issued_date?'Issued '+fmt(ba.issued_date,tz):'')+metric('NEXT PAYMENT',variable&&(!valid(pay)||p===0)?'Variable':money(p),pa.next_payment_date?'Expected '+fmt(pa.next_payment_date,tz):'')+'</div>';
 if(valid(bill)&&(ba.period_from||ba.period_to||ba.due_date||num(ba.closing_balance)!==null)){out+='<div class="section"><h3>Latest statement</h3>'+ (ba.period_from&&ba.period_to?line('Billing period',fmt(ba.period_from,tz)+' – '+fmt(ba.period_to,tz)):'')+(ba.due_date?line('Due date',fmt(ba.due_date,tz)):'')+(num(ba.closing_balance)!==null?line('Closing balance',money(num(ba.closing_balance))):'')+'</div>';}
 if(c.show_payment_schedule!==false&&(pa.frequency||pa.payment_method))out+='<div class="section"><h3>Payment schedule</h3>'+(pa.frequency?line('Frequency',words(pa.frequency)):'')+(pa.payment_method?line('Method',words(pa.payment_method)):'')+'</div>';
 if(c.show_refunds!==false&&valid(refund)){out+='<div class="section"><h3>Refund information</h3>'+line('Status',words(refund.state))+(num(ra.maximum_refund)!==null?line('Maximum reported refund',money(num(ra.maximum_refund))):'')+(num(ra.amount)!==null&&refund.state!=='None requested'?line('Latest request',money(num(ra.amount))):'')+(ra.payment_date?line('Expected refund date',fmt(ra.payment_date,tz)):'')+'</div>';}
 if(b?.attributes?.account_status)out+=notice('Account status: '+words(b.attributes.account_status));
 return out+notice('Read-only · Payment dates estimated · Balance may not be refundable.');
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
 const html=fields.map(([key,label,kind])=>{const v=this.cfg[key]??(key==='title'?TITLE:'');if(kind==='boolean')return '<label class="check"><input data-key="'+key+'" type="checkbox" '+(this.cfg[key]!==false?'checked':'')+'>'+esc(label)+'</label>';if(kind==='sensor'){const options=Object.keys(states).filter(k=>k.startsWith('sensor.')).sort();return '<label>'+esc(label)+'<select data-key="'+key+'"><option value="">Automatic / not selected</option>'+[...new Set([...options,...(v?[v]:[])])].map(k=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>';}return '<label>'+esc(label)+'<input data-key="'+key+'" type="'+(kind==='number'?'number':'text')+'" '+(kind==='number'?'step="any"':'')+' value="'+esc(v)+'"></label>';}).join('');
 this.shadowRoot.innerHTML='<style>label{display:block;margin:12px 0;font-size:13px}.check{display:flex;align-items:center;gap:8px}.check input{width:auto;margin:0}input,select{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:9px;border-radius:5px;border:1px solid var(--divider-color,#888);background:var(--card-background-color,#fff);color:var(--primary-text-color,#222)}</style>'+html;
 this.shadowRoot.querySelectorAll('[data-key]').forEach(el=>el.addEventListener('change',()=>{const c={...this.cfg};if(el.type==='checkbox')c[el.dataset.key]=el.checked;else if(el.value==='')delete c[el.dataset.key];else c[el.dataset.key]=el.type==='number'?Number(el.value):el.value;this.cfg=c;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:c},bubbles:true,composed:true}));}));}
}
if(!customElements.get(TAG))customElements.define(TAG,Base);
if(!customElements.get(TAG+'-editor'))customElements.define(TAG+'-editor',Editor);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type===TAG))window.customCards.push({type:TAG,name:TITLE,description:DESC,preview:false});

})();

;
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

;
/* EDF Rewards Card | v0.3.2 | PeterBuch4 | unofficial */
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
 return out+'<a class="rewards-link" href="https://www.edfenergy.com/flextras-rewards" target="_blank" rel="noopener noreferrer">Explore EDF Flextras rewards <span aria-hidden="true">↗</span></a>'+notice('Open Flextras in the EDF app to see your personal rewards.');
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

