import {handle} from './local.mjs'
import {answer} from './host.mjs'
export const name='jusgo-v9-dsh'
export const inject=['connection','llm']
export function apply(ctx){
 ctx.connection.fetch.register({path:'/api/jusgo.v9',methods:['POST'],requestBody:'buffered',async fetch(req){
  if(req.method!=='POST'||req.headers.get('x-jusgo-v9')!=='1')return new Response(null,{status:403})
  try{
   const p=await req.json()
   if(p.name==='host_chat')return Response.json({structuredContent:await answer(ctx.llm,p.arguments)})
   return Response.json((await handle({id:1,method:'tools/call',params:p})).result)
  }catch(e){return Response.json({isError:true,content:[{type:'text',text:/^(仅允许|模型|问题或|未配置|UAT|请核对)/.test(e.message)?e.message:'调用失败，请检查 DSH 当前模型、授权或网络'}]})}
 }})
}
