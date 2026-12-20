// DC parameter sweeps use the same circuit topology and Rust solver as the editor.
(() => {
  'use strict';
  const types = new Set(['battery','resistor','diode','led','switch','inductor','capacitor']);
  const measures = { current: 'A', voltage: 'V' };
  const round = (x,digits=5) => Number(x.toPrecision(digits));
  const escape = s => String(s).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const pause = () => new Promise(resolve => setTimeout(resolve,0));
  const unitFor = (p,max=Math.abs(p.value)) => {
    if (p.type === 'battery') return max > 0 && max < 1 ? [0.001,'mV'] : [1,'V'];
    return max >= 1e6 ? [1e6,'MΩ'] : max >= 1000 ? [1000,'kΩ'] : [1,'Ω'];
  };
  const options = (parts,id) => parts.map((p,i) =>
    '<option value="'+i+'"'+(p.id===id?' selected':'')+'>'+escape(p.id)+' · '+escape(p.name)+'</option>'
  ).join('');
  const metric = (value,u) => {
    const e = value ? Math.min(3,Math.max(-4,Math.floor(Math.log10(Math.abs(value))/3))) : 0;
    return [1000**e,['p','n','µ','m','','k','M','G'][e+4]+u];
  };

  function graph(plot, samples) {
    const w = Math.max(240,plot.clientWidth || 420), h = 172;
    const left = 58, right = w-26, top = 14, bottom = h-28;
    const xs = samples.map(p=>p.x), ys = samples.map(p=>p.y);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const span = hi-lo;
    if (span < 1e-11*Math.max(1,Math.abs(hi))) {
      const pad = Math.max(1e-3,0.1*Math.abs(hi));
      lo -= pad;
      hi += pad;
    } else {
      // Prefer a zero baseline when it is near the visible range.
      lo = lo>=0 && lo<span*0.35 ? 0 : lo-span*0.06;
      hi = hi<=0 && -hi<span*0.35 ? 0 : hi+span*0.06;
    }
    const px = i => left+(right-left)*i/(samples.length-1);
    const py = y => bottom-(y-lo)*(bottom-top)/(hi-lo);
    const label = (x,y,t,a='middle') =>
      '<text x="'+x+'" y="'+y+'" text-anchor="'+a+'" fill="#536f73" font-size="11">'+t+'</text>';
    const fmt = x => {
      const v = String(round(x,4));
      return v.length <= 7 ? v : x.toExponential(1);
    };
    let grid = '';
    for (let i=0;i<=4;i++) {
      const v = lo+i*(hi-lo)/4, y = py(v);
      grid += '<path d="M'+left+' '+y+'H'+right+'" stroke="#d5e5e2" stroke-dasharray="3 4"/>';
      grid += label(left-8,y+4,fmt(v),'end');
    }
    const steps = w>=365 ? 4 : 2;
    for (let i=0;i<=steps;i++) {
      const x = left+(right-left)*i/steps;
      const v = xs[0]+(xs.at(-1)-xs[0])*i/steps;
      grid += label(x,bottom+19,fmt(v),i===steps ? 'end' : i===0 ? 'start' : 'middle');
    }
    const line = ys.map((y,i)=>(i?'L':'M')+px(i).toFixed(2)+' '+py(y).toFixed(2)).join('');
    plot.innerHTML = '<svg width="100%" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="直流扫描折线图">'+
      '<defs><linearGradient id="sweep-fill" x2="0" y2="1"><stop stop-color="#42bea4" stop-opacity=".34"/>'+
      '<stop offset="1" stop-color="#42bea4" stop-opacity=".03"/></linearGradient></defs>'+grid+
      '<path d="'+line+'V'+bottom+'H'+left+'Z" fill="url(#sweep-fill)"/>'+
      '<path d="'+line+'" fill="none" stroke="#087465" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>'+
      '<path id="sw-guide" stroke="#b66418" stroke-dasharray="3 3"/>'+
      '<circle id="sw-dot" r="5" fill="#f19a35" stroke="white" stroke-width="2"/></svg>';
    const guide = plot.querySelector('#sw-guide'), dot = plot.querySelector('#sw-dot');
    return {
      at(clientX) {
        const rect = plot.getBoundingClientRect();
        const f = ((clientX-rect.left)*w/rect.width-left)/(right-left);
        return Math.round(Math.max(0,Math.min(1,f))*(samples.length-1));
      },
      marker(i) {
        const x = px(i), y = py(ys[i]);
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
        guide.setAttribute('d','M'+x+' '+top+'V'+bottom);
      }
    };
  }

  // Column labels always start with a fixed word, so spreadsheet software never
  // treats a user-supplied ID as a formula. Data cells contain finite numbers only.
  function csv(data) {
    const quote = s => '"'+s.replace(/"/g,'""').replace(/[\r\n]/g,' ')+'"';
    return '\uFEFF'+[quote('输入 '+data.xLabel),quote('测量 '+data.yLabel)].join(',')+'\r\n'+
      data.samples.map(p=>round(p.x,14)+','+round(p.y,14)).join('\r\n')+'\r\n';
  }

  function open(project,selected) {
    const parts = project.parts.filter(p=>p.type!=='note');
    const inputs = parts.filter(p=>p.type==='battery' || p.type==='resistor');
    const outputs = parts.filter(p=>types.has(p.type) && p.pins.length===2);
    const title = '参数扫描';
    if (!window.Engine.available) return modal(title,'<p>Rust 计算核心未载入，无法扫描。</p>');
    if (!inputs.some(p=>p.type==='battery') || !outputs.length)
      return modal(title,'<p>请先放置直流电源，连接电阻或其他可测元件，再开始扫描。</p>');
    if (parts.length>512 || project.wires.length>2048 || parts.reduce((n,p)=>n+p.pins.length,0)>4096)
      return modal(title,'<p>请把扫描范围缩小到 512 个元件、4096 个引脚和 2048 根导线以内。</p>');
    const source = inputs.find(p=>p.id===selected) || inputs.find(p=>p.id==='R1') ||
      inputs.find(p=>p.type==='resistor') || inputs[0];
    const target = outputs.find(p=>p.id===selected && p!==source) || outputs.find(p=>p.id==='D1') ||
      outputs.find(p=>p!==source && p.type!=='battery') || outputs[0];
    modal(title,
      '<form id="tg-sweep" style="font-size:13px;font-variant-numeric:tabular-nums" novalidate>'+
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 12px">'+
      '<label>扫描元件<select id="sw-source">'+options(inputs,source.id)+'</select></label>'+
      '<label>测量元件<select id="sw-target">'+options(outputs,target.id)+'</select></label>'+
      '<div style="display:flex;gap:6px"><label style="min-width:0">起点<input id="sw-min" type="number" step="any" inputmode="decimal"></label>'+
      '<label style="min-width:0">终点<input id="sw-max" type="number" step="any" inputmode="decimal"></label></div>'+
      '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:6px">'+
      '<label>单位<select id="sw-unit"></select></label>'+
      '<label>测量值<select id="sw-kind"><option value="current">电流</option><option value="voltage">电压</option></select></label></div></div>'+
      '<div class="line"><label for="sw-count">采样点数</label><select id="sw-count" style="width:auto;margin-right:auto">'+
      '<option>11</option><option selected>31</option><option>61</option><option>101</option></select>'+
      '<button type="submit" id="sw-run" class="primary" style="background:var(--mint);padding:0 14px;height:36px">开始扫描</button></div>'+
      '<div id="sw-view" hidden style="background:linear-gradient(135deg,#f0f8f6,#f8fcfa);border:1px solid #dae9e4;border-radius:12px;padding:12px 10px 4px">'+
      '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;overflow-wrap:anywhere">'+
      '<div><small id="sw-x"></small><div style="font-size:17px;font-weight:600" id="sw-xvalue"></div></div>'+
      '<div style="text-align:right"><small id="sw-y"></small><div style="color:var(--mint);font-size:17px;font-weight:650" id="sw-yvalue"></div></div></div>'+
      '<div id="sw-plot" style="width:100%;touch-action:pan-y;cursor:crosshair;user-select:none"></div>'+
      '<input type="range" min="0" step="1" id="sw-index" aria-label="选择采样点" style="accent-color:var(--mint);padding:0;height:24px;margin:0"></div>'+
      '<div id="sw-status" role="status" style="overflow-wrap:anywhere;color:#965113"></div>'+
      '<div class="line" style="margin-bottom:0"><small id="sw-info">线性等距采样，不改动工程。</small>'+
      '<button type="button" id="sw-export" disabled style="height:36px;padding:0 12px">导出 CSV</button></div></form>');
    const form = document.querySelector('#content #tg-sweep');
    const el = id => form.querySelector('#sw-'+id);
    const lo=el('min'), hi=el('max'), u=el('unit'), slider=el('index'), plot=el('plot');
    let version=0, data=null, drawing=null, factor=1;
    const active = () => form.isConnected && form.closest('dialog')?.open;
    function preset() {
      const p = inputs[+el('source').value], battery = p.type==='battery';
      const v = p.value>0 ? p.value : (battery ? 3 : 330);
      const [scale] = unitFor(p);
      factor = scale;
      const choices = battery ? [[1,'V'],[0.001,'mV']] : [[1,'Ω'],[1e3,'kΩ'],[1e6,'MΩ']];
      u.innerHTML = choices.map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('');
      u.value = String(scale);
      lo.value = String(round(battery ? 0 : v*0.25/scale,10));
      hi.value = String(round(Math.min(battery ? 1e6 : 1e12,v*(battery ? 1.5 : 2.5))/scale,10));
    }
    function choose(i) {
      if (!data || !drawing) return;
      const p = data.samples[i];
      slider.value = String(i);
      drawing.marker(i);
      el('xvalue').textContent = round(p.x,6)+' '+data.xUnit;
      el('yvalue').textContent = round(p.y,6)+' '+data.yUnit;
      el('info').textContent = '采样点 '+(i+1)+' / '+data.samples.length+' · 拖动查看读数';
      slider.setAttribute('aria-valuetext',el('xvalue').textContent+'，'+el('yvalue').textContent);
    }
    function clear() {
      version++;
      data = drawing = null;
      el('view').hidden = true;
      el('export').disabled = true;
      el('status').textContent = '';
      el('info').textContent = '线性等距采样，不改动工程。';
    }
    async function run() {
      clear();
      const id = version, status = el('status');
      try {
        const src = inputs[+el('source').value], dst = outputs[+el('target').value];
        const key = el('kind').value, count = Number(el('count').value);
        const start = lo.valueAsNumber*factor, stop = hi.valueAsNumber*factor;
        if (!Number.isInteger(count) || count<2 || count>101) throw Error('采样点数需在 2 到 101 之间。');
        if (!Number.isFinite(start) || !Number.isFinite(stop) || stop<=start)
          throw Error('请输入有效范围，终点应大于起点。');
        if (src.type==='battery' ? start<0 || stop>1e6 : start<=0 || stop>1e12)
          throw Error(src.type==='battery' ? '电源范围为 0 到 10⁶ V。' : '阻值应大于 0 Ω，且不超过 10¹² Ω。');
        const sweepPart = {...src};
        const circuit = window.conductive({...project,parts:parts.map(p=>p===src?sweepPart:p)});
        if (circuit.wires.length>2048) throw Error('隐式连接与导线合计超过 2048 条，请缩小工程。');
        const samples = [], warnings = new Set();
        let peak = 0, last = performance.now();
        for (let i=0;i<count;i++) {
          const x = i===count-1 ? stop : start+(stop-start)*i/(count-1);
          if (i && x<=sweepPart.value) throw Error('采样间距过小，请加大范围或减少采样点。');
          sweepPart.value = x;
          const result = window.Engine.analyze(circuit);
          const value = result.readings[dst.id]?.[key];
          if (!result.ok || !Number.isFinite(value)) {
            const issue = result.issues.find(item=>item.level==='error');
            throw Error('第 '+(i+1)+' 点无法求解。'+(issue?.message || '请检查测量元件是否接入供电回路。'));
          }
          for (const issue of result.issues) if (issue.level==='warning') warnings.add(issue.id);
          samples.push({x:x/factor,y:value});
          peak = Math.max(peak,Math.abs(value));
          if (performance.now()-last>16) {
            el('info').textContent='扫描中 '+(i+1)+' / '+count;
            await pause();
            if (id!==version || !active()) return;
            last = performance.now();
          }
        }
        const [yscale,yUnit] = metric(peak,measures[key]);
        for (const p of samples) p.y /= yscale;
        const xUnit = u.selectedOptions[0].textContent;
        const xLabel = src.id+' · '+(src.type==='battery'?'电压':'阻值')+' ('+xUnit+')';
        const yLabel = dst.id+' · '+(key==='current'?'电流':'电压')+' ('+yUnit+')';
        data = {samples,xUnit,yUnit,xLabel,yLabel};
        el('x').textContent = 'X　'+xLabel;
        el('y').textContent = 'Y　'+yLabel;
        el('view').hidden = false;
        slider.max = String(count-1);
        drawing = graph(plot,samples);
        choose(Math.max(0,Math.min(count-1,Math.round((src.value-start)/(stop-start)*(count-1)))));
        el('export').disabled = false;
        if (warnings.size) status.textContent = '部分采样点存在模型或电气警告，涉及 '+warnings.size+' 项。请复核参数和元件模型。';
      } catch (error) {
        if (id===version) { clear(); status.textContent = error.message; }
      }
    }
    form.addEventListener('submit',event=>{ event.preventDefault(); run(); });
    for (const input of [lo,hi]) input.addEventListener('input',clear);
    for (const select of form.querySelectorAll('select')) {
      select.addEventListener('change',()=>{
        if (select===el('source')) preset();
        if (select===u) {
          for (const input of [lo,hi]) if (input.value!=='') input.value=String(round(+input.value*factor/+u.value,12));
          factor = +u.value;
        }
        run();
      });
    }
    slider.addEventListener('input',()=>choose(+slider.value));
    plot.addEventListener('pointerdown',e=>{
      if (!drawing) return;
      plot.setPointerCapture(e.pointerId);
      choose(drawing.at(e.clientX));
    });
    plot.addEventListener('pointermove',e=>{
      if (drawing && (e.buttons || e.pointerType==='mouse')) choose(drawing.at(e.clientX));
    });
    el('export').addEventListener('click',async()=>{
      if (!data) return;
      try {
        await saveFile('TraceGarden-sweep.csv',new Blob([csv(data)],{type:'text/csv;charset=utf-8'}));
      } catch (error) {
        if (error.name!=='AbortError') el('status').textContent = '导出失败。'+error.message;
      }
    });
    preset();
    run();
  }
  window.Sweep = Object.freeze({open});
})();
