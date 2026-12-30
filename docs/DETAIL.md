# JusGo International TMS

An ocean freight workspace for shippers, forwarders, and operations teams, bringing transport plans, sailing schedules, bookings, and shipment tracking into one panel. This release is read-only: every query goes directly to the UAT business systems, and nothing is submitted, emailed, or written back.

## What it covers

| Area | Description |
| --- | --- |
| Overview | An at-a-glance view of shipment totals, delivery risks on the current page, and items needing time verification, with prioritized actions. |
| Transport plans | Look up a plan by number, review segments, preview a conversion to booking, and check recommended forwarders. |
| Sailing schedules | Search ocean schedules within four weeks by port pair, departure date, carrier, and direct or transshipment routing, then compare cut-off times. |
| Booking collaboration | Review booking orders and details, including instructions, cargo, and operation logs, and compare valid quotes. |
| Shipment tracking | Trace shipments by waybill or master bill, inspect container-level milestones, and flag late-arrival risks. |
| JusGO AI assistant | A permanent chat panel on the left for natural-language schedule lookups, risk summaries, and model-only questions with the 「问模型 」 prefix. |

## Getting started

1. Open **国际海空 TMS V9** from the DSH sidebar.
2. Open **授权管理** in the top-right corner, enter your UAT API key, and save to verify.
3. Pick a chat model in **模型**; the default follows the current DSH session model.
4. Start from **智能工作台**, or switch to transport plans, sailing schedules, booking collaboration, or shipment tracking.

## Authorization

- `JUSLINK_KEY` is the default key for any data source without its own credential.
- 4PL shipments, JusGO schedules and bookings, and Sky Vigil subscriptions can each use an independent key, which takes precedence.
- With **在此设备记住授权** checked, keys are stored in the system keychain; otherwise they only last for the current session.
- Credentials stay on this machine.

## Data sources and limits

- Shipments: 4PL UAT ocean shipment API.
- Schedules and bookings: JusGO UAT APIs.
- Tracking subscriptions: Sky Vigil UAT API.
- Air freight and import release are not connected yet; the panel will not substitute ocean data or report "no record" for them.
- The panel only performs read-only queries and local drafts. Actions such as converting to a booking or selecting a schedule stay in preview.

## Troubleshooting

**Authorization not configured?** Open **授权管理** and enter a valid API key, or check whether the default key was saved.

**Model unavailable?** Select a model in the current DSH session, then choose **跟随 DSH 当前会话** in the panel.

**Empty results?** An empty result is not proof of no record. Interface failures and genuine empty results are different; verify the number, port codes, and date format first.
