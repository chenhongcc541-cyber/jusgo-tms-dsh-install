// TMS tools restricted to ocean, air and associated customs.
export const entries=[
  {
    "name": "itms_sky",
    "title": "搜索订阅",
    "hint": "按业务类型、编号和条件查海空运及中美关务订阅",
    "action": "sky",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind"
      ],
      "properties": {
        "kind": {
          "type": "string",
          "description": "业务类型",
          "enum": [
            "SEA",
            "AIR",
            "CN",
            "US"
          ]
        },
        "number": {
          "type": "string",
          "description": "可选单号（保留前导零与前缀；留空可查该业务全部订阅列表）"
        },
        "numberType": {
          "type": "string",
          "description": "可选单号细分：MASTER_BILL / BOOKING / CONTAINER / DECLARATION"
        },
        "matchMode": {
          "type": "string",
          "description": "可选匹配方式：exact（默认精确）或 like（模糊）"
        },
        "carrierCode": {
          "type": "string",
          "description": "可选承运商代码，多个用逗号分隔，如 COSU 或 123"
        },
        "pol": {
          "type": "string",
          "description": "可选起运港/发出地"
        },
        "pod": {
          "type": "string",
          "description": "可选目的港/目的地"
        },
        "status": {
          "type": "string",
          "description": "可选采集状态：SUCCEED / IN_COLLECTING / FAILED"
        },
        "errorCode": {
          "type": "string",
          "description": "可选运输异常编码（先经参考数据字典核实），如 WRCVE"
        },
        "quickFilter": {
          "type": "string",
          "description": "可选快捷筛选：EXCEPTION / ETA / AWAITING_LOADING / AWAITING_PICKUP / ETD / IN_TRANSIT / DELAY / IMPORT / EXPORT / DECLARATION_EXCEPTION / IS_HELD / ISF_FAILED"
        },
        "ieType": {
          "type": "string",
          "description": "可选中国关务进出口方向：I 或 E"
        },
        "mot": {
          "type": "string",
          "description": "可选美国关务运输方式：O（海运）或 A（空运）"
        },
        "subscriptionId": {
          "type": "string",
          "description": "可选精确十进制订阅 ID"
        },
        "page": {
          "type": "string",
          "description": "页码从 0 开始，默认 0"
        },
        "size": {
          "type": "string",
          "description": "每页条数 1-50，默认 20"
        },
        "sort": {
          "type": "string",
          "description": "可选排序，如 audit.createdTime,desc"
        }
      }
    }
  },
  {
    "name": "itms_sky_tracking",
    "title": "追踪详情",
    "hint": "先通过搜索订阅获取精确十进制订阅 ID，再查完整节点、集装箱、航段与到港分析",
    "action": "sky_tracking",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind",
        "subscriptionId"
      ],
      "properties": {
        "kind": {
          "type": "string",
          "description": "业务类型",
          "enum": [
            "SEA",
            "AIR",
            "CN",
            "US"
          ]
        },
        "subscriptionId": {
          "type": "string",
          "description": "通过 itms_sky 查出的完整十进制数字订阅 ID（切勿填提单号或箱号）"
        },
        "subAction": {
          "type": "string",
          "description": "海运支持 all（默认全量组合）、detail、detail_v2、containers、track_detail、vessel_track、warnings、booking、arrival_analysis、customs_tracking、route_actual、route_predicted、result；空运/美关支持 detail 或 result；中关仅支持 detail"
        }
      }
    }
  },
  {
    "name": "itms_sky_overview",
    "title": "统计概览",
    "hint": "按业务类型汇总天眼订阅总数与快捷筛选统计",
    "action": "sky_overview",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind"
      ],
      "properties": {
        "kind": {
          "type": "string",
          "description": "业务类型",
          "enum": [
            "SEA",
            "AIR",
            "CN",
            "US"
          ]
        },
        "carrierCode": {
          "type": "string",
          "description": "可选承运商代码筛选（单类查询时生效）"
        },
        "pol": {
          "type": "string",
          "description": "可选起运港筛选"
        },
        "pod": {
          "type": "string",
          "description": "可选目的港筛选"
        },
        "ieType": {
          "type": "string",
          "description": "可选中国关务方向：I 或 E"
        },
        "mot": {
          "type": "string",
          "description": "可选美国关务运输方式：O 或 A"
        }
      }
    }
  },
  {
    "name": "itms_sky_reference",
    "title": "参考数据",
    "hint": "查询节点、异常字典、船司与航司主数据",
    "action": "sky_reference",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "refType"
      ],
      "properties": {
        "refType": {
          "type": "string",
          "description": "字典类型",
          "enum": [
            "milestones",
            "shipping_companies",
            "airlines"
          ]
        },
        "groupCodes": {
          "type": "string",
          "description": "milestones 字典分组，逗号分隔，如 SKY_SEA_ERROR、SKY_AIR,SKY_AIR_ERROR"
        },
        "code": {
          "type": "string",
          "description": "可选承运商代码或 3 位航司前缀"
        },
        "keyword": {
          "type": "string",
          "description": "可选中文/英文名称关键词"
        },
        "subscriptionType": {
          "type": "string",
          "description": "船司支持的订阅类型：MASTER_BILL_NO / BOOKING_NO / CONTAINER_NO"
        }
      }
    }
  },
  {
    "name": "itms_sky_manage",
    "title": "新增天眼订阅",
    "hint": "只允许面板中已指定的单票新增。需要 DSH 单次确认。",
    "action": "sky_manage",
    "opType": "write",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind",
        "operation",
        "number",
        "carrierCode"
      ],
      "properties": {
        "kind": {
          "type": "string",
          "description": "运输方式",
          "enum": [
            "SEA",
            "AIR"
          ]
        },
        "operation": {
          "type": "string",
          "description": "只新增",
          "enum": [
            "subscribe"
          ]
        },
        "number": {
          "type": "string",
          "description": "目标号码"
        },
        "carrierCode": {
          "type": "string",
          "description": "船司代码或三位航司代码"
        },
        "subscriptionNoType": {
          "type": "string",
          "description": "海运必填",
          "enum": [
            "CONTAINER_NO",
            "BOOKING_NO",
            "MASTER_BILL_NO"
          ]
        }
      }
    }
  },
  {
    "name": "itms_schedule",
    "title": "船期搜索",
    "hint": "输入起运港和目的港五字码，如曼谷(THBKK)到上海(CNSHA)",
    "action": "schedule",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "pol",
        "pod"
      ],
      "properties": {
        "pol": {
          "type": "string",
          "description": "起运港五字码，如 THBKK"
        },
        "pod": {
          "type": "string",
          "description": "目的港五字码，如 CNSHA"
        },
        "etd": {
          "type": "string",
          "description": "可选开船日期 YYYY-MM-DD"
        },
        "weeksOut": {
          "type": "string",
          "description": "可选未来 1 到 8 周，如 4 或 8"
        },
        "carrier": {
          "type": "string",
          "description": "可选船司代码，如 COSCO / WHLC"
        },
        "transit": {
          "type": "string",
          "description": "可选直达或中转：direct 或 transit"
        },
        "page": {
          "type": "string",
          "description": "页码从 0 开始"
        }
      }
    }
  },
  {
    "name": "itms_schedule_detail",
    "title": "船期方案详情",
    "hint": "输入方案编码 solutionCode 或船期 ID",
    "action": "schedule",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [],
      "properties": {
        "solutionCode": {
          "type": "string",
          "description": "船期方案编码（与 id 二选一）"
        },
        "id": {
          "type": "string",
          "description": "船期 ID 字符串（与 solutionCode 二选一）"
        }
      }
    }
  },
  {
    "name": "itms_schedule_port_call",
    "title": "船舶挂靠港查询",
    "hint": "输入 9 位船舶 MMSI 号码",
    "action": "schedule",
    "opType": "read",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "mmsi"
      ],
      "properties": {
        "mmsi": {
          "type": "string",
          "description": "9 位船舶 MMSI 号码"
        }
      }
    }
  },
  {
    "name": "itms_fourpl",
    "title": "4PL 运单查询",
    "hint": "按完整 4PL 运单号查询当前节点与履约记录",
    "action": "fourpl",
    "opType": "read",
    "parameters": {
      "type": "object",
      "properties": {
        "shipmentNo": {
          "type": "string",
          "description": "完整 4PL 运单号"
        }
      },
      "required": [
        "shipmentNo"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "itms_review",
    "title": "海空履约核对",
    "action": "review",
    "opType": "read",
    "hint": "同票同租户核对。海运查 4PL、天眼、JusGO 船期参考。空运查 4PL 和天眼。",
    "parameters": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "mode",
        "number",
        "shipmentNo"
      ],
      "properties": {
        "mode": {
          "type": "string",
          "description": "运输方式",
          "enum": [
            "SEA",
            "AIR"
          ]
        },
        "number": {
          "type": "string",
          "description": "海运单号或空运主单号"
        },
        "shipmentNo": {
          "type": "string",
          "description": "完整 4PL 运单号"
        },
        "numberType": {
          "type": "string",
          "description": "海运必填",
          "enum": [
            "CONTAINER",
            "BOOKING",
            "MASTER_BILL"
          ]
        },
        "pol": {
          "type": "string",
          "description": "海运起运港五字码"
        },
        "pod": {
          "type": "string",
          "description": "海运目的港五字码"
        },
        "etd": {
          "type": "string",
          "description": "海运开船日 YYYY-MM-DD"
        },
        "subscriptionId": {
          "type": "string",
          "description": "多条时由用户选定的订阅 ID"
        }
      }
    }
  }
];
export const defs=Object.fromEntries(entries.map(e=>[e.name,e]));
export function validate(name,p){
 const schema=defs[name]?.parameters;
 if(!schema||!p||typeof p!=='object'||Array.isArray(p))return '参数格式错误';
 for(const k of schema.required)if(!Object.hasOwn(p,k)||!p[k])return '缺少 '+k;
 for(const [k,v] of Object.entries(p)){
  if(!Object.hasOwn(schema.properties,k)||typeof v!=='string'||!/^[\p{L}\p{N}][\p{L}\p{N}_ ./,\-]{0,119}$/u.test(v)||v.trim()!==v||/^sk-/i.test(v))return '请检查 '+k;
  const choices=schema.properties[k].enum;
  if(choices&&!choices.includes(v))return '不支持的 '+k;
 }
 if(p.subscriptionId&&!/^[1-9]\d{0,18}$/.test(p.subscriptionId))return '订阅 ID 需为十进制字符串';
 if(p.page&&!/^\d{1,4}$/.test(p.page)||p.size&&(!/^\d{1,2}$/.test(p.size)||+p.size<1||+p.size>50))return '请检查分页';
 if(p.shipmentNo&&!/^[A-Za-z0-9][A-Za-z0-9_.\/-]{0,79}$/.test(p.shipmentNo))return '请提供单个完整 4PL 运单号';
 if(name==='itms_schedule_detail' && !!p.id===!!p.solutionCode)return '方案编码和 ID 二选一';
 if(p.mmsi&&!/^\d{9}$/.test(p.mmsi))return 'MMSI 需为九位数字';
 if(p.etd&&(!/^\d{4}-\d\d-\d\d$/.test(p.etd)||isNaN(Date.parse(p.etd))||new Date(p.etd).toISOString().slice(0,10)!==p.etd))return '开船日格式 YYYY-MM-DD';
 if(p.weeksOut&&(!/^[1-8]$/.test(p.weeksOut)||p.etd)||p.transit&&!['direct','transit'].includes(p.transit))return '请核对开船日、周数或中转条件';
 if(name==='itms_schedule'||p.mode==='SEA'){
  if(![p.pol,p.pod].every(x=>/^[A-Z]{2}[A-Z0-9]{3}$/.test(x||''))||p.pol===p.pod)return '请提供不同的起运港和目的港五字码';
  if(p.mode&&!p.numberType)return '请指定海运编号类型';
 }
 if(p.mode==='AIR'&&(p.pol||p.pod||p.etd||p.numberType))return '空运请使用 MAWB，不传海运字段';
 if(p.mode||name==='itms_sky_manage'){
  if(!/^[a-zA-Z0-9][a-zA-Z0-9.\/-]{1,79}$/.test(p.number))return '请输入单个编号';
  if((p.mode||p.kind)==='AIR'&&!/^\d{3}-?\d{8}$/.test(p.number))return '空运主单应为三位前缀加八位数字';
 }
 if(name==='itms_sky_manage'&&(p.kind==='SEA'?(!p.subscriptionNoType||!/^\w{2,12}$/.test(p.carrierCode)):(p.subscriptionNoType||!/^\d{3}$/.test(p.carrierCode)||!p.number.startsWith(p.carrierCode))))return '请核实单号类型、船司或航司代码';
 if(p.matchMode&&!['like','exact'].includes(p.matchMode))return '请确认匹配方式';
 return '';
}

