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
