function tenantIds(data,set){
 if(data&&typeof data==='object')for(const [k,v] of Object.entries(data)){
  if(['tenantId','tenant_id'].includes(k)&&v!=null&&v!=='')set.add(String(v));
  else tenantIds(v,set);
 }
}
function idOf(r){const v=r?.id??r?.subscriptionId;return (typeof v==='string'||Number.isSafeInteger(v))&&/^[1-9]\d{0,18}$/.test(String(v))?String(v):null}
export async function review(p,run){
 const sea=p.mode==='SEA',sources={},gaps=[],trace=[],seen=new Set();
 let halt;
 async function read(name,params){
  if(halt)return;
  const r=await run(name,params);
  trace.push({name,state:r.errorKind||r.state,at:new Date().toISOString()});
  if(['cancelled','connection_changed'].includes(r.state)){halt=r.state;return}
  if(r.state!=='ready'||!r.data){gaps.push(name+' / '+(r.errorKind||'empty'));return}
  tenantIds(r.data,seen);
  if(seen.size>1){halt='tenant_conflict';return}
  return sources[name]=r.data;
 }
 const four=await read('itms_fourpl',{shipmentNo:p.shipmentNo});
 if(four?.shipmentNo!=null&&String(four.shipmentNo)!==p.shipmentNo)return {state:'shipment_conflict'};
 const search=await read('itms_sky',{kind:p.mode,number:p.number,...(sea?{numberType:p.numberType}:{}),matchMode:'exact',page:'0',size:'50'});
 if(search){
  const rows=search.content;
  if(!Array.isArray(rows))gaps.push('unknown_search_format');
  else if(!rows.length)gaps.push(+search.totalElements>0?'incomplete_page':'no_match');
  else{
   const multi=rows.length!==1||+search.totalElements>1||search.hasNext===true||search.last===false||+search.totalPages>1;
   const hits=p.subscriptionId?rows.filter(r=>idOf(r)===p.subscriptionId):multi?[]:rows;
   const row=hits.length===1?hits[0]:null,sid=idOf(row);
   const field=({MASTER_BILL:'masterBillNo',BOOKING:'bookingNo',CONTAINER:'containerNo'})[p.numberType]||'masterBillNo';
   if(!sid)gaps.push(p.subscriptionId?'verify_selection':multi?'choose_subscription':'invalid_subscription_id');
   else if(row[field]!=null&&String(row[field]).replace(/-/g,'')!==p.number.replace(/-/g,''))return {state:'number_conflict'};
   else{
    const t=await read('itms_sky_tracking',{kind:p.mode,subscriptionId:sid,subAction:sea?'all':'detail'});
    if(t?.subscriptionId!=null&&String(t.subscriptionId)!==sid)return {state:'subscription_conflict'};
    if(t&&(!Object.keys(t).length||sea&&!t.detail))gaps.push('no_detail');
    if(t&&sea&&(!t.track_detail||t.track_detail.length===0))gaps.push('no_events');
    for(const [k,v] of Object.entries(t||{}))if(v?.unavailable)gaps.push('unavailable / '+k);
   }
  }
 }
 if(sea){
  const sailing=await read('itms_schedule',{pol:p.pol,pod:p.pod,...(p.etd?{etd:p.etd}:{weeksOut:'4'})});
  if(sailing&&(!Object.keys(sailing).length||[sailing,sailing.content,sailing.list,sailing.solutions].some(a=>Array.isArray(a)&&!a.length)))gaps.push('no_schedule_match');
 }
 if(halt)return {state:halt};
 return {state:gaps.length?Object.keys(sources).length?'partial':'unavailable':'ready',mode:p.mode,scope:'用户确认同票、同租户，未自动验证关联',scheduleRole:sea?'船期仅作参考':'不查船期',trace,gaps,sources};
}

