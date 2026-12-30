// Only classify explicit unsupported business requests, not generic import routes.
export function unsupportedScene(question){
 const q=String(question||'');
 if(/进口放行|进口清关|海关放行|报关放行|放行回执|进口[^。！？]{0,20}放行|清关(?:状态|进度|结果|情况|异常)|是否(?:已|已经)?清关|customs\s+clearance/i.test(q))return 'import'
 if(/空运|航空运单|航空货运|航班|\b(?:MAWB|HAWB|AWB)(?=\b|\d)|(?:^|[^\d])\d{3}[- ]\d{8}(?!\d)/i.test(q))return 'air'
 return ''
}
export const sceneNames={air:'空运分批',import:'进口放行'}
export function unavailableAnswer(scene){
 return {answer:sceneNames[scene]+'的真实业务接口尚未接通，当前无法核实该业务。未执行实时查询，不代表没有记录，也不能使用海运数据替代。',trace:[],results:[],unavailable:scene}
}

