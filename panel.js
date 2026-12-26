 function Panel({ctx}){
  const current=ctx.uiSession.adapter.current
  const id=React.useSyncExternalStore(f=>current.subscribe(f),()=>current.getSnapshot().key)
  async function loaded(event){
   const w=event.currentTarget.contentWindow
   const load=async()=>{
    if(!id||current.getSnapshot().key!==id)throw Error('请先在 DSH 打开一个聊天会话并选择模型')
    return ctx.modelDirectories.directoryFor(id).load()
   }
   let list=[{label:'跟随 DSH 当前会话'}]
   try{
    const state=await load()
    if(!state.current)list[0].label+='（尚未选择）'
    for(const g of state.groups)for(const m of g.models)list.push({label:g.id+' / '+m.id,provider:g.id,model:m.id})
   }catch{list[0].label+='（等待会话）'}
   list.push({label:'独立模型 · 本机配置',external:true})
   async function send(p){
    if(p.name==='host_verify'){
     let m;try{m=(await load()).current}catch{}
     p={name:'host_verify',arguments:m?{provider:m.provider,model:m.model}:{}}
    }
    if(p.name==='tms_chat'){
     let {modelIndex,question,history}=p.arguments
     let c=list[modelIndex]
     if(!c)throw Error('请重新选择模型')
     if(c.external)p.arguments={question,history}
     else{
      const state=await load()
      const m=modelIndex===0?state.current:c
      if(!m||!state.groups.some(g=>g.id===m.provider&&g.models.some(x=>x.id===m.model)))throw Error('请在 DSH 选择可用模型，未自动切换')
      const signature=JSON.stringify([m.provider,m.model])
      if(send.last&&send.last!==signature)history=''
      send.last=signature
      p={name:'host_chat',arguments:{question,history,provider:m.provider,model:m.model,reasoningEffort:m.reasoningEffort}}
     }
    }
    const res=await fetch('api/jusgo.v9',{method:'POST',credentials:'same-origin',redirect:'error',headers:{'content-type':'application/json','x-jusgo-v9':'1'},body:JSON.stringify(p),signal:AbortSignal.timeout(210000)})
    if(!res.ok)throw Error('DSH 服务返回 HTTP '+res.status)
    const output=await res.json()
    if(p.name==='host_chat'&&output.structuredContent)output.structuredContent.trace.unshift(p.arguments.provider+' / '+p.arguments.model)
    return output
   }
   w.initTms(send,list)
  }
  return h('iframe',{key:id||'none',srcDoc:html,onLoad:loaded,title:'JusGO V9',style:{width:'100%',height:'100%',border:0}})
 }
