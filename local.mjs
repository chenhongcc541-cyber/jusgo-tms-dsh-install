import {rpc} from './core.mjs'
import {createAuth,runtimeStore} from './auth.mjs'
const auth=createAuth(null,runtimeStore({explicitHome:process.env.TMS_HOME,underNodeTest:!!process.env.NODE_TEST_CONTEXT}))
export const authAction=(name,a)=>name==='host_auth_status'?auth.status():name==='host_auth_disconnect'?auth.disconnect():auth.update(a)
export const handle=j=>rpc(j,auth.config())
