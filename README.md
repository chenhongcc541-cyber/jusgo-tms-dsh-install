# International TMS · V9 DSH plugin
Pre-release candidate. DSH >=0.3.0-rc.4 <0.4.0, Node >=22.19. No installation dependencies.
The install package contains only the application, read adapters and a gated UAT booking adapter, model integration, local task management and synthetic tests. The installer includes approved fixed read-only UAT routing and field mappings, but no credentials, sample shipments or local databases.
After installing from an approved public Git repository, restart DSH and open the TMS panel. It defaults to the current configured DSH model. Users can select another configured model. Only send logistics data to models approved for this purpose.
Connect via the top-right authorization dialog. Enter a default API Key, or expand advanced settings for independently issued source keys. The connector configuration is built in; no import, separate file, or local environment file is needed. Blank input preserves saved credentials, source-specific credentials override the default, and disconnect removes this plugin's stored credentials. Mac persistence uses a dedicated system Keychain service. Other platforms are session-only until native secure storage is validated. The plugin never reads the old business uat.env or another plugin's credentials. The fixed routing metadata is never accepted from the authorization UI. Follow-up tasks remain local. UAT booking actions require an eligible host and a separate user confirmation for each action.
Optional independent model configuration: ~/.jusgo-tms/ai.env with AI_URL (HTTPS chat/completions), AI_MODEL and AI_KEY.
Run npm test for synthetic regression. DSH real-host installation, real model calls and authorized business data have to be verified separately before release. Ocean workflow coverage only; air workflow not completed.

V9 interaction regression: deterministic identifier lookup, shared result state, localized validation, safe rich-text rendering, bounded scrolling and historical-warning versus container-event separation. Real DSH GUI verification remains required.

For isolated DSH QA only, launch the isolated DSH host process with both TMS_QA_PROFILE=1 and TMS_HOME set to a newly created dedicated directory. This selects a separate Keychain service for that directory and a separate follow-up SQLite database. Do not run authorization-clear or task-mutation tests against an ordinary DSH profile. Existing non-QA custom TMS_HOME behavior and normal Keychain service remain unchanged. Node unit tests use in-memory mock credential storage on all platforms.

## 1.1.0-test.7
Test-branch preview: compact conversation composer, on-demand query mode and model options, preserved draft and visible conversation on model changes, IME keyboard handling, and safer isolated QA. Automated regression: 30 tests. Native DSH acceptance and real-data coverage of the air-split and import-clearance scenarios remain pending; not a production release.

## 1.1.0-test.8
Fixed manual-query vs late AI response races, error/empty result distinction, authorization context reset and stale follow-up responses, protocol-reported version, and narrow host layout constraints. Node tests include focused regressions for these issues. The test branch also contains CI for synthetic bridge browser tests and Node isolation on Linux/macOS; it does not replace native DSH or authorized real-data acceptance.

## 1.1.0-test.9
The four workbench entries now distinguish ocean fulfillment, air splitting, sailing comparison and import release. Air split and import release have **not** been integrated: explicit requests return an unavailable state without calling ocean tools or the model. No fabricated records or unapproved endpoints. The authorization dialog includes an explicit Run Diagnostics action; this checks the installed host's authorized read-only ocean APIs and sends only a neutral connectivity probe to the current DSH model. The report contains counts and pass/fail/blocked statuses, not shipment identifiers, credentials or raw responses. `tms_verify` is also available in the generic MCP protocol. Where the native DSH tool registry is available, the plugin also registers `jusgo_tms_verify` for an Agent to call when explicitly asked. Registration and actual model invocation are distinct checks. This is an execution diagnostic, not a native GUI end-to-end test or proof of the unconnected air/import scenarios. The test branch is not a production release.

## 1.1.0-test.10
工作台展示本次已加载的全部业务。部分读取失败时明确提示，支持仅重试失败项。修复查询条件残留和部分空运、进口清关意图误判。空运分批与进口放行尚无已核实的真实数据接入。DSH Web 的隔离跟进测试不使用业务凭据。

## 1.1.0-test.11
选择单据后，可直接问“这票有异常吗？”或“核对结果”。这些问题依据本次已加载记录回答，展示查询时间。更换单据或返回列表会丢弃过期回复。
运单详情按主提单发起只读轨迹核对。在途详情仅比对已加载的运单。主提单、箱号、起运港、目的港和租户分开判定。不合并记录，不用相同授权密钥推定同租户。现有适配器缺少可确认的共同租户字段。
箱级和主单信号冲突时要求复核。已还空不自动解除预警，明确恢复节点才显示已恢复。核对仅覆盖返回数据，不推断未返回的箱或未来状态。

## 1.1.0-test.12
混合船期查询会检查已浏览页面是否重复。点击“分类复核”可按原条件分别查询直达和中转，每类最多 12 页。按承运人、船名、航次、起讫港、开到时间和运输方式核对。存在重复、查询中断、总数或已浏览航次不一致时保留原结果。复核后可返回原页。该检查不能证明舱位或运价。

## 1.1.0-test.14 候选版
海运运单按当前授权实时读取租户节点字典，优先采用集装箱组名称，其次海运组名称。字典未命中时仅使用当前节点明确名称或同码明细。没有名称时显示轨迹更新时间，未把更新时间当作事件时间。未获得中文名称的编码只保留在详情中。
箱级更新优先处理全部还空、部分还空和节点差异，历史预警留在详情。模型只接收处理后的业务进度，不猜测原始节点代码。
在已授权且可访问 UAT 的隔离验收环境中运行 node qa/live-nodes.mjs。仅做只读查询，输出汇总数。退出码 0 表示本次样本通过，1 为核验未通过，2 为前置条件不足。该脚本不推送代码或更改授权。

## 1.1.0-test.15 · 订舱协同（历史版本）

在 DSH 侧栏打开「国际海空 TMS V9」，在智能工作台选择「订舱协同」。已配置 JusGO 的用户直接进入订舱单列表。船期和订舱共用 JusGO 授权，未单独配置 JusGO 时共同使用默认授权。缺少两者时才提示连接。Mac 可沿用本机已有钥匙串记录。

- 订舱单支持按单号查询、分页、状态合计核对、货代回执、进度和结果。输入历史单号可额外核对是否命中。总数取自接口。
- 订舱需求按 UAT 契约检查可用性。独立需求接口未发布时，仅在 UAT 明确支持关联单号筛选时查已转单数据并标注范围。
- 从运单或船期详情可带入港口与日期，保留跨系统来源，不自动合单。发起订舱可填六项需求、比选前后七天的已返回船期、预览邮件。成本待询价。
- 邮件与候选写操作只提供预览。跟进计划需确认保存到本机，未启用后台发信或定时轮询。空运分批、进口放行、真实联调不在离线测试通过范围内。

## 1.1.0-test.16 · 工作台对话与海运整箱订舱

普通问题在工作台原位回答。明确输入单号且查询唯一命中才从对话打开单据。问「可以创建订舱吗」直接显示海运出口需求表单，支持从文本预填港口五字码、日期及箱型箱量。原有运单信息仅在用户点击「带入订舱需求」后使用。

1. 沿用 JusGO 授权。宿主默认只读。管理员按原订舱协同规范在启动 DSH 的进程环境中配置 JUSGO_BOOKING_ALLOW_WRITE=1 并重启，且当前 JusGO 账户须有对应 UAT 权限。无需新增密钥。插件不会自动开启写权限。
2. 输入六项需求。可比选船期。需要提交给货代时先选择一名邮件协同货代，核对主邮箱。未选择货代可以仅创建草稿。提交前需有可核验的邮件货代，暂不支持抄送或含附件的提交。
3. 核对同航线最近十条候选及当前账户组织，明确确认后创建草稿。货好日期按北京时间零点传递，开航时间采用所选船期。根据返回 ID 查详情，核对状态和单号。每次确认有效五分钟、仅可用一次。
4. 另行核对提交信息。确认提交可能触发邮件。发送、接单、放舱均以独立回执为准。模型和通用工具不具备提交权限。本机进程阻止相同请求重复提交，进程重启后不保留此锁。超时或结果不明时先核对单据与操作日志，禁止盲目重试。

## 1.1.0-test.18 · 本地候选
DSH 交互面板复用船期的 JusGO 授权。未配置本地开关时允许逐票核对并确认 UAT 请求，JusGO 服务端决定实际权限。已显式设置 JUSGO_BOOKING_ALLOW_WRITE 且值不为 1 时保持只读。通用工具和对话模型仍然只允许预览。

## 1.1.0-test.19 · UAT 订舱授权复用修复

修复此前订舱协同查询出现 0 票的问题：订舱读取与写入回执使用 `JUSGO_KEY`，缺失时优先复用宿主已保存的订舱协同 UAT 令牌（原订舱协同 UAT 工具同一把授权，指纹在诊断中脱敏展示），最后才回落共享 JusLink 钥匙串记录。此前直接回落 JusLink 记录导致使用了一把订舱名下无数据的钥匙串凭证，接口与分页本身没有问题。回执链同样适用该顺序。节点测试在内存凭证模式下运行，不会读取宿主凭证或发送真实请求；隔离 QA 钥匙串行为不变。
>>>>>>> a736282 (test.19: reuse the approved host JusGO booking UAT token before the shared JusLink keychain credential)

## 1.1.0-test.20 · Mac 验收候选

以本节和 acceptance/RUN.md 为准。DSH Agent 仅执行真机验收和通过后快进发布，不接手修改。用户授权沿用 test.18。test.19 起，本机 SQLite 在发起写入前按授权与请求记录防重标识，重启保留。结果不明或完全相同的委托被阻止时先查原单和操作日志。

从「订舱协同」打开指定单据，查看「货代回执」。仅对当前货代、有效且可确认的回执开放费用核对。确认回执、取消原单、终止后重新订舱均需在面板逐次确认。取消还需完整单号及原因。重订不自动提交新单。提交可能通知货代，未取得业务授权时不得操作。对话模型不能执行这些写入。

「启动订舱监控」按本机授权分开保存。DSH 运行时定时核对，重启补查。邮件时间须以发信记录和同单线程相互核对，或人工凭证登记。补料仅生成可编辑的本机回复草稿。发信、送达、回执确认和实际放舱分开核对。插件不调用数字人回调，不代替后台伪造回写，不用其他系统的单据补齐记录。

## 1.1.0-test.21 · 结果、换货代与重要提醒

- 订舱结果有明确运单和确认回执时，从「订舱结果」选择「补录订舱结果」。只允许人工核对后补录缺失的放舱号、船名、航次、ETD 和 ETA。前后均按订舱单和运单分别获取结果。此操作不模拟数字人回调。
- 终止单可选择「换货代重新填写」，原单保持不变。新委托需另选货代并重新走草稿和提交确认。已有草稿提交时展示抄送与附件清单，确认前变更即失效。实际邮件与送达以后台及测试邮箱为准。
- 监控设置可选择开启 Mac 重要提醒，默认关闭。系统通知只含通用文案。macOS 通知命令成功仅表示命令完成，需实机核对实际展示和工作台已读。
