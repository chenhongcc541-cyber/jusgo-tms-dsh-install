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
