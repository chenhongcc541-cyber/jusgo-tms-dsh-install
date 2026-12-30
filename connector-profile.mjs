// Fixed read-only UAT adapter configuration. Contains no user credentials.
export const connectorProfile = {
  "tms_4pl": {
    "query": {
      "page": "$page",
      "size": 10,
      "sort": "id,desc"
    },
    "rowsPath": "data.content",
    "totalPath": "data.totalElements",
    "pagesPath": "data.totalPages",
    "successPath": "success",
    "boxesPath": "containers",
    "boxFields": {
      "containerNo": "containerNo",
      "milestoneName": "milestoneName",
      "milestoneCode": "milestoneCode",
      "time": "time",
      "eventDesc": "eventDesc"
    },
    "url": "https://uat.jusda.ai/api/juslink-4pl-spm-app/shipment-orders/page-search-details",
    "headers": {
      "clientId": "juslink_4pl_spm_app",
      "Accept-Language": "zh-CN"
    },
    "body": {
      "isOwner": true,
      "transportModeCodeEq": "TPM_SEA",
      "shipmentNoLike": "$number"
    },
    "fields": {
      "shipmentNo": "shipmentNo",
      "waybillNo": "waybillNo",
      "currentMilestoneCode": "currentMilestoneCode",
      "logisticsOrderStatusCode": "logisticsOrderStatusCode",
      "traceUpdateTime": "traceUpdateTime",
      "masterBill": "transportInfo.masterBill",
      "carrierName": "transportInfo.carrierName",
      "originStandardCode": "transportInfo.originStandardCode",
      "destinationStandardCode": "transportInfo.destinationStandardCode",
      "requiredTimeOfDeparture": "transportInfo.requiredTimeOfDeparture",
      "requiredTimeOfArrival": "transportInfo.requiredTimeOfArrival",
      "etd": "transportInfo.etd",
      "eta": "transportInfo.eta",
      "atd": "transportInfo.atd",
      "ata": "transportInfo.ata",
      "delayReason": "transportInfo.delayReason"
    }
  },
  "tms_sky": {
    "query": {
      "page": "$page",
      "size": 10
    },
    "rowsPath": "data.content",
    "totalPath": "data.totalElements",
    "pagesPath": "data.totalPages",
    "successPath": "success",
    "boxesPath": "containers",
    "boxFields": {
      "containerNo": "containerNo",
      "milestoneName": "milestoneName",
      "milestoneCode": "milestoneCode",
      "time": "time",
      "eventDesc": "eventDesc"
    },
    "url": "https://uat.jusda.ai/api/sky-vigil-service/sea-subscription-record/page-search",
    "headers": {
      "clientId": "sky_vigil",
      "Accept-Language": "zh-CN"
    },
    "body": {
      "masterBillNoEq": "$number"
    },
    "rules": [
      {
        "when": {
          "kind": "CONTAINER"
        },
        "body": {
          "masterBillNoEq": "$unused",
          "containerNoIn": [
            "$number"
          ]
        }
      },
      {
        "when": {
          "kind": "BOOKING"
        },
        "body": {
          "masterBillNoEq": "$unused",
          "bookingNoEq": "$number"
        }
      }
    ],
    "fields": {
      "masterBillNo": "masterBillNo",
      "bookingNo": "bookingNo",
      "polFiveCode": "polFiveCode",
      "podFiveCode": "podFiveCode",
      "milestoneName": "milestoneName",
      "eventDesc": "eventDesc",
      "eventTime": "eventTime",
      "lastUpdatedTime": "lastUpdatedTime",
      "eta": "eta",
      "carrierCode": "carrierCode"
    }
  },
  "tms_schedule": {
    "query": {
      "page": "$page",
      "size": 10
    },
    "rowsPath": "data.content",
    "totalPath": "data.totalElements",
    "pagesPath": "data.totalPages",
    "successPath": "success",
    "url": "https://uat.jusda.cloud/api/schedule-dynamic-management/schedule/search",
    "headers": {
      "clientId": "jus_go",
      "Accept-Language": "zh-CN"
    },
    "body": {
      "polCode": "$pol",
      "podCode": "$pod",
      "etd": "$etd",
      "weeksOut": "4",
      "carrierCode": "$carrier"
    },
    "rules": [
      {
        "when": {
          "mode": "direct"
        },
        "body": {
          "isTransit": "0"
        }
      },
      {
        "when": {
          "mode": "transit"
        },
        "body": {
          "isTransit": "1"
        }
      }
    ],
    "fields": {
      "scac": "scac",
      "vessel": "vessel",
      "voyage": "voyage",
      "polCode": "polCode",
      "podCode": "podCode",
      "etd": "etd",
      "eta": "eta",
      "transitTime": "transitTime",
      "isTransit": "isTransit",
      "cyCutoff": "cyCutoff",
      "siCutoff": "siCutoff",
      "vgmCutoff": "vgmCutoff",
      "bookingCutoff": "bookingCutoff",
      "updateTime": "updateTime"
    }
  }
}

