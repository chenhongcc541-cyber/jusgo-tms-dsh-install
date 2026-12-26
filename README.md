# International TMS · V9 DSH plugin
Pre-release candidate. DSH >=0.3.0-rc.4 <0.4.0, Node >=22.19. No installation dependencies.
The install package contains only the application, generic read-only adapter, model integration, local task management and synthetic tests. The installer includes approved fixed read-only UAT routing and field mappings, but no credentials, sample shipments or local databases.
After installing from an approved public Git repository, restart DSH and open the TMS panel. It defaults to the current configured DSH model. Users can select another configured model. Only send logistics data to models approved for this purpose.
Connect via the top-right authorization dialog. Enter a default API Key, or expand advanced settings for independently issued source keys. The connector configuration is built in; no import, separate file, or local environment file is needed. Blank input preserves saved credentials, source-specific credentials override the default, and disconnect removes this plugin's stored credentials. Mac persistence uses a dedicated system Keychain service. Other platforms are session-only until native secure storage is validated. The plugin never reads the old business uat.env or another plugin's credentials. The fixed routing metadata is never accepted from the authorization UI. Follow-up tasks remain local; no logistics writes are performed.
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


## 1.1.0-test.13 candidate
Code-only 4PL milestones are no longer mislabeled as generic evidence-insufficient business states. When the API returns a milestone code without a localized name, the UI displays the raw code and marks its business name as pending dictionary maintenance; it does not guess a translated milestone. Records with neither a name nor code are shown separately as having no returned transport node. This is a safe display correction, not proof of the dictionary mapping. Live tenant dictionary lookup and native user-machine DSH acceptance remain pending.
