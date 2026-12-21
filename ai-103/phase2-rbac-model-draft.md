# Phase 2 — RBAC model (on paper)

**Status: DESIGN AGREED ON PAPER, 2026-09-16.** This is the first item on
the Phase 2 entry checklist. Claude drafted it from the app design Gerard
chose on Sep 16 and from Microsoft Learn. **Gerard took option (a) on all
seven decisions (D1–D7) and ruled that new resources follow CAF naming,
even where existing names do not.** Rows marked **VERIFY** are what the docs
say and must be confirmed with a real call at build time. Nothing here is
deployed.

> **Status update, 2026-10-01 (Claude, from the Sep 21-30 records).** This model
> is now **built**. M9 (identities and roles), M11 pass 1 (upload to result) and
> M11 pass 2 (sign-in) are deployed, so the Resources table now reads
> "deployed". **Every VERIFY is settled.** See "VERIFY ledger (M11's
> done-when)" just before the Sources section. The one row still interim is
> **row 10**: the app is assigned to the test user directly until the Entra ID
> P2 trial allows a group assignment.
>
> **Update, 2026-10-07 (Claude drafted; Gerard ran every command).** Row 10 is
> **no longer interim**, so no row in this model is. On the P2 trial's first
> day the group **IIP Results Viewers (dev)** was assigned to the app
> (`m11-entra-20261007a`), the direct assignment was deleted by CLI, and
> `iip-ca-test` was refused (AADSTS50105). Once made a member of the group
> (`m11-entra-20261007b`), it reached the results page.
>
> **Decision, 2026-10-22 (Gerard chose; Claude researched and drafted): row 10
> after the P2 trial.** Microsoft Learn says assigning a group to an
> enterprise app needs Entra ID P1/P2, and a direct user assignment works on
> Free. Learn does not say what happens to an *existing* group assignment when
> the licence lapses. The only evidence is one Microsoft Q&A answer (existing
> assignments kept, new ones blocked). Also untested: whether redeploying
> `entra.bicep`, which re-sends `viewersGroupAssignment`, fails on Free.
> **Chosen: test, then switch.** The group stays through the trial, and C9
> doesn't touch it. On 2026-11-07, `iip-ca-test` (a group member with no direct
> assignment) signs in to the results page, and the result is recorded
> (allowed or AADSTS50105). Then, whatever the result, row 10 goes back to a
> direct assignment of `iip-ca-test` in `entra.bicep`, and the group assignment
> is deleted by CLI. **Why:** the test gives a real finding the docs don't
> cover, and the end state doesn't depend on a licence the tenant won't have.
> Steps and cost (about 10 + 30 min) are in Todoist.
>
> **Done, 2026-12-21 (Gerard ran every command; Claude edited `entra.bicep`).**
> The test ran later than planned, with the trial `Suspended`. **Finding:** the
> existing group assignment still let `iip-ca-test` in (sign-in log Success,
> Correlation ID `33115295-5b1a-4e16-93ea-f104e4288ae7`), so the lapsed licence
> did not switch it off, at least while Suspended. Then row 10 went back to a
> direct assignment (`m11-entra-20261221a`), the group's row was deleted by
> CLI, and the re-test reached the results page through the direct row
> (Success, Correlation ID `13074a87-dda1-414f-9cd2-283630c8d7bf`). The group
> stays, with no access. Not tested: the `Deleted` state.

## The app this model is for

A topic and thumbnail are uploaded to Blob storage, which triggers an Azure
Function (Flex Consumption plan). The Function runs the M7 agent and writes
the results to Blob. A small results page, behind an Entra ID sign-in, lists
the results. Conditional Access is enforced on that sign-in during a timed
Entra ID P2 trial.

## Principles

1. **Keyless.** Every workload identity uses a managed identity and RBAC.
   There are no account keys or connection strings. Once the migration is
   done, `disableLocalAuth` is set on the Foundry account and shared-key
   access is turned off on storage. Key Vault ends up with little or nothing
   to hold, and that is the intended result.
2. **Narrowest role at the narrowest scope.** Container before account,
   resource before resource group. Data roles, not Contributor.
3. **People get no Azure data access through the app.** Viewers sign in to
   the page. The page reads results through the Function's identity, so
   viewers never hold an Azure role.
4. **Foundry uses the Foundry roles.** Microsoft Learn says not to assign
   `Cognitive Services *` roles or `Azure AI Developer` for Foundry work. The
   Foundry roles were recently renamed; for example, **Foundry User** was
   **Azure AI User**, with the same role ID.

## Resources

**Naming rule (Gerard, Sep 16): new resources follow CAF**, using
`{abbreviation}-{workload}-{env}-{region}-{instance}`. Storage accounts use
the same parts without hyphens. The abbreviations come from CAF's "Abbreviation
recommendations for Azure resources" page, checked on Sep 16. Existing
names that don't fit (`aif-dev-wus-01` has no workload token) are not
renamed; renaming would mean recreating the resources. Where two resources
of the same type differ only in purpose, the instance number tells them
apart and a `purpose` tag says what each is for. The tags on every new
resource are `owner`, `env`, `region`, `managed-by:bicep`, `project:iip` and
`purpose`.

| Resource | Status | Name | CAF abbreviation |
|---|---|---|---|
| Resource group | exists | `rg-iip-dev-wus-01` | `rg` |
| Foundry account / project | exists | `aif-dev-wus-01` / `proj-iip-dev-wus-01` | `aif` / `proj` |
| App data storage (containers `uploads`, `results`) | exists (new containers) | `stiipdevwus01` | `st` |
| Key Vault | exists | `kv-iip-dev-wus-01` | `kv` |
| Function app | deployed | `func-iip-dev-wus-01` | `func` |
| Flex Consumption plan | deployed | `asp-iip-dev-wus-01` | `asp` |
| Function host storage (D3) | deployed | `stiipdevwus02` (purpose: function-host) | `st` |
| Function managed identity (D2) | deployed | `id-iip-dev-wus-01` (purpose: function-runtime) | `id` |
| CI/CD managed identity (D6) | deployed | `id-iip-dev-wus-02` (purpose: github-deploy) | `id` |
| Application Insights | deployed | `appi-iip-dev-wus-01` | `appi` |
| Log Analytics workspace | deployed | `log-iip-dev-wus-01` | `log` |
| Event Grid system topic (blob events) | deployed | `egst-iip-dev-wus-01`, with a **system-assigned** identity (row 14) | `egst` |
| Event queue (D-M11-1 (b)) | deployed | `upload-events` on `stiipdevwus01` *(name proposed 2026-09-24; CAF has no queue abbreviation)* | — |
| Poison queue | deployed | `upload-events-poison` on `stiipdevwus01`, **declared in Bicep** rather than left to the runtime (row 16) | — |
| Sign-in managed identity (D-M11-2 (b)) | deployed | `id-iip-dev-wus-03` (purpose: easyauth-fic) | `id` |

**Entra ID objects are outside CAF,** which only covers Azure resources.
Their proposed names are:
- the app registration for the results page: **IIP Results (dev)**;
- the viewers group: **IIP Results Viewers (dev)**.

*(Both created 2026-09-30 by `infrastructure/iip/entra.bicep`, along with the
test user `iip-ca-test@letter7.onmicrosoft.com`, which is created by CLI.)*

These are display names, not resource names. An earlier draft of this page
used an `app-` prefix for the app registration. It was dropped, because
`app` is CAF's abbreviation for a web app and would have implied a resource
that doesn't exist.

## Role assignments

| # | Identity | Scope | Role | Why |
|---|---|---|---|---|
| 1 | Gerard (admin user) | Subscription **and two management groups** | Owner, plus Contributor at the tenant root *(all existing)* | Single-admin lab: creates resources and assigns roles. **A documented exception — see D1, which was corrected on 2026-09-21 because it understated this.** |
| 2 | Gerard | `aif-dev-wus-01` | Foundry User | Keyless local development runs (`DefaultAzureCredential`). Probably assigned automatically when the project was created; check before adding. |
| 3 | Gerard | `stiipdevwus01` | Storage Blob Data Contributor | Upload test inputs and read results once shared-key access is off. Owner is a control-plane role only and does **not** grant blob data access. |
| 4 | Function identity `id-iip-dev-wus-01` | `aif-dev-wus-01` | Foundry User | Runs the agent. The tools also make direct model calls: the judge (gpt-5-4), the image audit (gpt-5-4-mini) and Vision Read. Foundry Agent Consumer alone would cover calling the agent but not those model calls. **VERIFY** that Foundry User covers Vision Read and the Evaluation SDK. D5: scoped to the account. |
| 5 | Function identity | `stiipdevwus01` / `uploads` | Storage Blob Data Reader | Reads the blob that triggered the run. **VERIFY:** the identity-based blob-trigger docs list Blob Data Owner + Queue Data Contributor on the trigger's connection account. Try container-scoped Reader first, and widen only if the trigger fails. Record what was actually required. **Amended 2026-09-24:** under D-M11-1 (b) there is no blob trigger. The queue message names the blob, and the Function reads it with the SDK under its own identity. The blob-trigger guidance (Blob Data Owner) no longer applies, and container-scoped Reader is the expected answer. Still **VERIFY** with a real read at M11. |
| 6 | Function identity | `stiipdevwus01` / `results` | Storage Blob Data Contributor | Writes results; the results page lists and reads them. |
| 7 | Function identity | Host storage `stiipdevwus02` | Storage Blob Data Owner, Storage Queue Data Contributor | Needed by the Functions host (`AzureWebJobsStorage`) and for the deployment package. Microsoft Learn also lists Storage Account Contributor when blob triggers are used. That is a broad control-plane role, so **VERIFY** it is really needed before assigning it. **Amended 2026-09-24:** under D-M11-1 (b) there is no blob trigger, and Microsoft's host-required column is blank for the queue trigger. So **Storage Account Contributor drops out**, and Storage Queue Data Contributor here is probably droppable too: its only listed reason was the blob extension. Microsoft's `AzureWebJobsStorage` minimum is Storage Blob Data Owner, plus **Storage Table Data Contributor** so the host can write diagnostic events. **VERIFY** at M11: start with Blob Data Owner + Table Data Contributor, and add Queue Data Contributor only if the host asks for it. |
| 8 | Function identity | `appi-iip-dev-wus-01` | Monitoring Metrics Publisher | Telemetry authenticated with Entra ID, so Application Insights can also disable local auth. |
| 9 | Foundry project identity | `aif-dev-wus-01` | Foundry User *(automatic)* | Microsoft's minimum assignment. M7's tools run client-side, in the Function, so the project identity needs **nothing** on storage. |
| 10 | Group **IIP Results Viewers (dev)** | Enterprise app **IIP Results (dev)** | App assignment, with "Assignment required" = Yes | Only group members can sign in. **No Azure RBAC.** **Built 2026-09-30, INTERIM:** "Assignment required" is on, and the group exists with no members. The app is assigned to row 11's user **directly** (Default Access). letter7 has no Entra licences, and assigning a group to an app needs P1/P2 (Gerard: user first, group on P2 trial day 1). **Proven:** unassigned, the user got AADSTS50105; assigned, it reached the results page. **Global Administrators bypass this gate** (Microsoft), so it can only be tested with a non-admin. **[AS DESIGNED 2026-10-07,** P2 trial day 1. The group is assigned (Default Access, `m11-entra-20261007a`) and the direct assignment was deleted by CLI. Re-tested with `iip-ca-test`: with neither path, AADSTS50105 (sign-in log 17:43:23Z, error 50105, Correlation ID `6a3aaa06-6190-441f-a6da-3f60416c8cdf`); as a group member (`m11-entra-20261007b`), it reached `/api/results` (sign-in log 17:53:18Z, Correlation ID `f3e78331-3d8e-421d-95dd-14383249ccc5`). Membership is declared in `entra.bicep` with **replace** semantics (Gerard): the template is the whole member list.**]** **[2026-12-21: BACK TO DIRECT,** as decided 2026-10-22. With the P2 trial `Suspended`, the group path still worked (Success, Correlation ID `33115295-5b1a-4e16-93ea-f104e4288ae7`). Then `iip-ca-test` was assigned directly (`m11-entra-20261221a`), the group's row deleted by CLI, and the re-test passed (Success, Correlation ID `13074a87-dda1-414f-9cd2-283630c8d7bf`). The group remains, with no access.**]** |
| 11 | CA test user | Member of row 10's group | — | The subject for Conditional Access in report-only mode, then enforced. **Created 2026-09-30:** `iip-ca-test@letter7.onmicrosoft.com` (**IIP CA Test User (dev)**), a member with no directory role, created by CLI. Its password was generated on Gerard's machine and changed at first sign-in. Assigned to the app directly until the group swap (row 10). **[2026-10-07: the group's only member; the direct assignment is deleted.]** **[2026-12-21: assigned to the app directly again (row 10); still the group's only member.]** |
| 12 | CI/CD identity `id-iip-dev-wus-02` (D6: in scope) | `func-iip-dev-wus-01` | Website Contributor | GitHub Actions deploys code over OIDC (federated credential). No stored secret, and no rights outside the Function app. |
| 13 | Gerard | `stiipdevwus01` | Storage Blob Delegator *(existing; not in Bicep, like row 3)* | `m3_analyze.py --blob` signs its 30-minute read-only SAS with a user delegation key (M3 keyless migration, `fcc55b6`, decision (A)). Load-bearing since 2026-09-23. *(Promoted from the M9 build-time note, 2026-09-24.)* |
| 14 | Event Grid system topic `egst-iip-dev-wus-01` — **system-assigned** identity | `stiipdevwus01` **(account)** — *was queue `upload-events`; widened 2026-09-24, Gerard: the queue-scoped grant made the event subscription's create-time validation fail 3/3 over ~20 min ("Managed Identity Authorization Error"). The check appears to run against the destination `resourceId`, which is the account; Microsoft Learn's steps say "on the storage account". **Confirmed:** the account-scoped redeploy succeeded first time (deployment `m11-app-pass1-20260924`), and the orphaned queue-scoped grant was then deleted. Cost: the topic can add messages to any queue on the account (today two); no read or delete.* | Storage Queue Data Message Sender | D-M11-1 (b): delivers `BlobCreated` events to the queue with its own identity (`deliveryWithResourceIdentity`); no webhook, no key. **Must be system-assigned:** once the account has a firewall or network rule (M12), Event Grid can deliver to a queue only with a system-assigned identity plus *Allow Azure services on the trusted service list*. A user-assigned identity isn't supported there at all (Microsoft Learn, Event Grid storage-queue handler). Account-scoped (see Scope). |
| 15 | Function identity `id-iip-dev-wus-01` | `stiipdevwus01` / queue `upload-events` | **IIP Queue Trigger (dev)** *(custom role `d28c60b2-…`, this RG only: Action `queues/read`; DataActions `messages/read`, `messages/process/action`, `messages/write`)* | The queue trigger's documented minimum (Microsoft Learn, *Configure connections … Grant permissions to an identity*). Queue-scoped, not account-scoped (Gerard, 2026-09-24: the queue lives on the app data account, so these roles cover this one queue only). **[2026-09-25: the documented minimum is not enough.** It can't call Update Message, so a failed message can't be released and `visibilityTimeout` never applies. Fixed with the custom role, deployed as `m11-row15-stage1-20260925`. Decisions (Gerard): a custom role, not the built-in Contributor, which would add Clear Messages plus ARM queue delete and write; and ending as ONE custom role, reached in two stages so each test changes one thing. Stage 2, folding Reader and Processor into it, is next. See the First-light findings.**]** **[2026-09-28, stage 2b: the two built-ins were removed from Bicep, deployed (`m11-row15-stage2b-20260928`), and deleted by hand. The custom role is now the only role on this row. NOT YET VERIFIED ALONE: it does everything both built-ins did, so no test could separate them while the deletion was still propagating. The failure-path and scale-from-zero re-tests are the next session's first item.]** **[VERIFIED ALONE 2026-09-29, about 24 h after the deletes. Failure path (confirmed-pause method): try 1 at 15:48:50Z, try 2 at 15:50:33Z, **+103 s, not 10 min**; zero `AuthorizationPermissionMismatch` rows across `AppExceptions` and `AppTraces`; the host moved the message to `upload-events-poison` at 15:50:33Z, and it was peeked there. Scale-from-zero: after about 50 min idle, uploaded 16:40:04Z; a new host started at 16:40:20Z (its `QueuesOptions` startup trace); `process_upload` Succeeded in 43.9 s and wrote `results/row15-scale0/20260929T164105Z.json`. The custom role alone does everything the two built-ins did. Gerard ran every command; Claude designed the checks.]** |
| 16 | Function identity | `stiipdevwus01` / queue `upload-events-poison` | Storage Queue Data Message Sender | After 5 failed attempts the runtime **adds** the message to `<queue>-poison`. Row 15's roles can't add messages, and Microsoft's table has no footnote for this (the blob trigger's row does). The poison queue is **declared in Bicep** so the runtime never needs create-queue rights (Gerard, 2026-09-24). **VERIFY** at M11 by forcing five failures and confirming the message lands in the poison queue. **[VERIFIED 2026-09-25.** Two failures, not five: five is the runtime default, and `host.json` sets `maxDequeueCount` to 2. Method: Gerard's upload-then-delete approach, made deterministic by pausing the Function (`AzureWebJobs.process_upload.Disabled`) until the blob was gone, so a real Event Grid message named a missing blob and `get_blob_properties()` raised on both tries. The host logged *"Message has reached MaxDequeueCount of 2. Moving message to queue 'upload-events-poison'"* (17:41:38Z), and the message was peeked in the poison queue under row 18. Repeated at 19:04:35Z. Model cost $0. **Found along the way:** row 15 can't release a failed message; see the First-light findings.**]** |
| 17 | Sign-in identity `id-iip-dev-wus-03` | — | **None (no Azure RBAC)** | D-M11-2 (b): attached to `func-iip-dev-wus-01` as a user-assigned identity, and trusted by a **federated identity credential** on the **IIP Results (dev)** app registration, so built-in authentication needs no client secret. Dedicated to this purpose per Microsoft: it *"should only be assigned to the App Service or Azure Functions application through this registration."* **Built and proven 2026-09-30:** credential `fic-id-iip-dev-wus-03` (issuer `login.microsoftonline.com/<tenant>/v2.0`, subject = the identity's principal ID, audience `api://AzureADTokenExchange`). The app setting `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` holds `-03`'s client ID. The authorize request carries `response_type=code+id_token`, and sign-in completes with no secret anywhere. `az role assignment list --all` for `-03` returns nothing. |
| 18 | Gerard | `stiipdevwus01` / queues `upload-events` and `upload-events-poison` | Storage Queue Data Reader | Operator read access: peek the working queue and inspect poison messages. Read-only and queue-scoped, one assignment per queue. Added 2026-09-25 by CLI (Gerard's decision) to verify row 16, and kept: reading the poison queue is a normal operator task. **Not in Bicep**, like rows 3 and 13. |

## First-light findings (M11 pass 1, 2026-09-24)

These rows were confirmed by a real upload the Function processed end to end
(`results/item4-key-cutting-FLAW-brand/20260924T191158Z.json`):
- **Row 4:** Foundry User covers the agent, the judge, Vision Read and
  gpt-5-4-mini **under the managed identity in production**, not only under
  Gerard.
- **Row 5:** container-scoped Blob Data Reader is enough for the SDK read. The
  broader blob-trigger guidance no longer applies.
- **Row 6:** container-scoped Blob Data Contributor is enough for the result write.
- **Row 7:** Blob Data Owner + Table Data Contributor were enough for the host.
  **Storage Queue Data Contributor and Storage Account Contributor were not
  needed** and are not assigned.
- **Row 15:** Reader + Message Processor were enough for the queue trigger.
  **[2026-09-25: on the success path only.** When a run fails, the host calls
  Update Message to apply `host.json`'s `visibilityTimeout` (1 min), and it gets
  **403 `AuthorizationPermissionMismatch`**: the stack trace runs
  `QueueProcessor.ReleaseMessageAsync` → `QueueClient.UpdateMessageAsync`. The
  message keeps the 10-minute visibility it was retrieved with, so the retry
  comes 10 min later, not 1. Microsoft's permissions table maps Update Message
  to `messages/write`, which neither role has.
  **Fixed the same day** with the custom role **IIP Queue Trigger (dev)**
  (`messages/write` only, on `upload-events`). **Proven** at 21:00Z: try 1 failed,
  **no 403**, try 2 about 100 s later, then the move to poison. The built-in
  Contributor had been removed 52 min earlier. The action itself was proven
  with Gerard's identity on the poison queue. The update was allowed with the
  custom role, and refused once it was removed, with Message Processor still held
  (a negative control). **Open, recorded rather than resolved:** the
  Function's assignment still got 403 **65 min** after it was created, although
  Gerard's identical user assignment worked within ~7 min, and built-in
  Contributor on the Function worked within ~20 min. By 21:00Z it worked.
  Two explanations fit equally: (a) a managed identity's new *custom*-role
  assignment took 65–110 min to take effect; (b) adding and then removing
  Contributor refreshed the identity's cached permissions. It was created in
  the same deployment, seconds after the role definition.**]**
- **Row 14:** needed **account** scope; see its row.

- **Row 8** (confirmed the same afternoon): App Insights has `DisableLocalAuth:
  true`, so it accepts only Entra-signed telemetry, and in the 3 hours after
  the deploy it received 491 traces, 2 requests (the two uploads), 44 custom
  metrics and 21 performance counters. Monitoring Metrics Publisher on the
  component is sufficient.

**Still VERIFY:** row 16 (the poison path).
**[Verified 2026-09-25; see row 16.]**

## Build-time findings (M9, 2026-09-21)

This page promised that **VERIFY** rows and guesses would be confirmed with a
real call at build time. They were. Four corrections:

- **Row 9 is NOT automatic.** This page said "Foundry User *(automatic)* —
  Microsoft's minimum assignment." `az role assignment list` on
  `aif-dev-wus-01` returned **nothing** before M9. Microsoft Learn explains it:
  the automatic assignment happens only when the resource is created through the
  portal or Foundry UI, and "doesn't apply when deploying Foundry from SDK or
  CLI" — which is how this account was built. So the project managed identity
  had been running since July without one of the two assignments Microsoft calls
  the minimum. M7 never noticed, because its tools authenticate with account keys
  and the orchestrator runs as Gerard. **M10 would have walked into this**: the
  keyless migration removes the keys that were hiding it. Assigned by M9.
- **Row 3 already existed.** Gerard held Storage Blob Data Contributor at
  account scope on `stiipdevwus01` before M9. It is therefore NOT declared in
  `infrastructure/iip/modules/rbac.bicep` — Azure enforces uniqueness on the
  (principal, role, scope) triple, so declaring it under a generated name would
  have failed the deployment with `RoleAssignmentExists`. Row 3 is satisfied,
  just not by the template.
- **Row 2 is redundant today, and declared anyway.** Gerard holds Foundry User
  at **subscription** scope, which inherits to the account and is how
  `m7_orchestrator.py` authenticates keylessly. The account-scope grant adds
  nothing right now. Declared deliberately (Gerard, Sep 21) so the narrow grant
  lives in IaC and tightening the subscription later cannot silently break local
  development. Removing the subscription-scope grant is tracked in
  `phase2-orientation.md`'s Phase 2 Backlog, **after M10** — until then the broad
  grant is the load-bearing one.
- **Gerard also holds Storage Blob Delegator** on `stiipdevwus01`, which is not
  in the table above. It grants user-delegation SAS keys. Harmless, left alone,
  recorded so the next audit does not treat it as a surprise.
  **[Updated 2026-09-23: no longer incidental.** M3's keyless migration
  (`fcc55b6`, decision (A), Gerard) makes `m3_analyze.py --blob` sign its
  30-minute read-only SAS with a user delegation key, which needs exactly this
  role plus row 3's data role. It is now load-bearing: removing it breaks
  `--blob` (the `--file` path is unaffected). Like row 3 it pre-existed and is
  not declared in Bicep. Promote it to a numbered row when this table is next
  revised.**]** **[Promoted to row 13, 2026-09-24.]**

**Verified after deployment.** All five declared rows (2, 4, 5, 6, 9) exist at
the intended scope with the intended role and principal. Rows 5 and 6 are at
**container** scope, not account scope, as principle 2 requires. Rows 7, 8 and 12
are deferred to M11, which creates the resources they point at; `id-iip-dev-wus-02`
exists already, so row 12 is a one-line addition then.

**Row 4's VERIFY is CLOSED — 2026-09-22.** Foundry User covers both Vision Read
and the Evaluation SDK, each confirmed by a real keyless call
(`probe_keyless_vision.py`, `probe_keyless_eval.py`) against the account-scope
grant, with the subscription-scope grant removed first so nothing broader could
carry it.

**But read *why* it covers them, because the reason is not the reassuring one.**
Foundry User's `dataActions` are the single wildcard
`Microsoft.CognitiveServices/*` (role definition
`53ca6127-db72-4b80-b1b0-d745d6d5456d`, read 2026-09-22). It covers Vision Read
because it covers everything on the account — not because Vision was granted
deliberately. Two consequences this page should not bury:

- **Principle 2 is not currently satisfied for row 4, and cannot be.** There is
  no narrower built-in role covering both OpenAI inference and Vision Read,
  because `aif-dev-wus-01` is one shared AIServices account serving both. That
  is a real cost of the shared-account decision, and it is stated here as an
  accepted trade-off rather than left implicit. **Foundry Agent Consumer** is
  worth evaluating at M11 for principals that only call agents.
- **Foundry User can read the account keys.** Its `actions` include
  `Microsoft.CognitiveServices/accounts/listkeys/action` and
  `.../projects/connections/listsecrets/action`. Keyless *code* does not remove
  the *permission* to retrieve a key. `disableLocalAuth` does. Tracked in the
  Phase 2 backlog.

**A doc correction that came out of the same work.** The Image Analysis SDK
documentation names **Cognitive Services User** as the Entra prerequisite for
Vision. That page is stale: Microsoft Learn's current Foundry RBAC guidance
lists Cognitive Services User as a **legacy Azure AI Services role** and
Foundry User as its Foundry-native successor. Anything in this project that
reaches for Cognitive Services User is reaching for a deprecated role. *(Caught
by Gerard, 2026-09-22, against Claude's incorrect recommendation to assign it
as a remediation.)*

**Role NAMES are mid-rename; key on the GUID.** Foundry User, Foundry Owner,
Foundry Account Owner and Foundry Project Manager were previously Azure AI
User/Owner/Account Owner/Project Manager, and Microsoft's own guidance is to
use the role definition ID in code rather than the name while the rename rolls
out. Role IDs and permissions are unchanged. Any `--role "Foundry User"` in a
script or runbook is fragile; `--role 53ca6127-db72-4b80-b1b0-d745d6d5456d` is
not.

**[Closed 2026-09-24; see "First-light findings": container-scoped Blob Data
Reader is enough. Under D-M11-1 (b) there is no blob trigger at all.]**
~~**Still VERIFY, and still open:** whether container-scoped Blob Data Reader is
enough for the event-based blob trigger (row 5), which needs the trigger, so~~
M11.

## Deliberately given nothing

- **Key Vault:** no data-plane assignments are planned, because nothing
  keyless needs a secret. D7: Key Vault is kept, empty on purpose, and still uses RBAC authorization.
- **No workload identity** holds Contributor or Owner anywhere.
- **Viewers** hold no Azure roles (principle 3).
- **AI Search** (`srch-iip-dev-wus-01`, from M5) is not used by the Phase 2
  app, so no assignments are made there **for the app**.
  **Amended 2026-09-22 (M10).** M10's scope includes the M5 scripts, which are
  clients of this service, so two assignments now exist on it — to Gerard's
  user principal only, never to a workload identity:

  | Principal | Scope | Role | Why |
  |---|---|---|---|
  | Gerard (`fdc0b6bb-…`) | `srch-iip-dev-wus-01` | Search Index Data Reader | `m5_retrieve.py` queries the index. A **dataAction**. |
  | Gerard (`fdc0b6bb-…`) | `srch-iip-dev-wus-01` | Search Index Data Contributor | `m5_index.py` uploads documents. A **dataAction**. |

  **[2026-10-30: Search Index Data Contributor REMOVED; just-in-time from now
  on (Gerard's decision).** The Oct 30 security-trimming lab's cleanup deleted
  this standing grant: the lab's step design (Claude's) deleted both lab roles
  without checking which one already existed. Gerard chose to leave it off,
  because nothing writes to `loan-agreement-index` today. If `m5_index.py` is
  re-run, grant it first (`az role assignment create --assignee-object-id
  <gerard> --assignee-principal-type User --role
  8ebe5a00-799e-43f5-93ac-243d3dce84a7 --scope <srch-iip-dev-wus-01 id>`), then
  remove it afterwards. Search Index Data Reader stays, for `m5_retrieve.py`.
  Verified by `az role assignment list --include-inherited` at 14:21 Phoenix
  (STATUS.md, Oct 30 entry).**]**

  `m5_index.py` also creates the index, which is a **control-plane** action
  normally needing Search Service Contributor. Gerard's Owner inheritance on the
  `Non-Prod` management group covers it today. **That inheritance is why
  `probe_keyless_search.py` step [3/3] succeeded, and that success is not
  evidence any workload identity could do the same.** If index creation ever
  moves to an automated identity, Search Service Contributor must be granted
  explicitly.

  **Amended 2026-10-15:** API keys are off on the service
  (`p2-searchkeysoff-20261015`, `infrastructure/iip/README.md` "Search keys
  off"), so these two assignments, plus the Owner inheritance above, are now
  the only way into its data. `probe_keyless_search.py` passed 3/3 after the
  change.

  **Free tier, settled empirically 2026-09-22.** Microsoft Learn contradicts
  itself: three pages say RBAC and keyless work on any tier including free, one
  says keyless clients need a billable tier, and a fifth says free "doesn't
  support managed identities for Entra ID authentication". The reading that
  reconciles them — and that the probe confirms — is that free supports
  **inbound** Entra auth (a client authenticating *to* the service) but not
  **outbound** managed identity (the service authenticating to storage, for
  indexers). The M5 scripts are clients. **No service recreate, no paid tier, no
  recurring bill.**

## Decisions (Gerard chose option (a) on all seven, Sep 16)

| ID | Question | Options; **(a) was chosen for every one** |
|---|---|---|
| D1 | Your admin posture | (a) **Chosen.** Keep the existing standing access and document it as a single-admin exception. PIM is the enterprise answer and is out of scope. **See the correction below — what (a) actually keeps is broader than this row originally said.** (b) Day to day: Contributor plus **Role Based Access Control Administrator**, restricted to the roles in this table, at resource-group scope. Owner is kept only as break-glass. |
| D2 | Function identity type | (a) **User-assigned.** Bicep can create it and assign roles before the app exists, and it survives the app being recreated. (b) System-assigned: simpler, but tied to the app's lifetime. |
| D3 | Function host storage | (a) **Separate account.** It keeps the broad host roles (row 7) off the app data account. (b) Reuse `stiipdevwus01`: one less resource, but row 7's roles would land on the data account. |
| D4 | Where the results page runs | (a) An HTTP-triggered function on the same Function app, with built-in App Service Authentication: one compute resource. ~~**VERIFY** that Flex Consumption supports it.~~ **Confirmed 2026-09-30:** built-in authentication runs on the Flex app (deployed as `m11-signin-easyauth-20260930`) and serves the results page. (b) A separate App Service (Basic tier or higher), billed hourly. |
| D5 | Foundry role scope | (a) The account, which is what Microsoft Learn's minimum assignments use. (b) The project, which is narrower; confirm that model and Vision calls still work. |
| D6 | CI/CD in Phase 2? | (a) Yes: row 12, with GitHub OIDC. AI-103 names CI/CD integration. (b) Later: deploy from your account for now. |
| D7 | Key Vault after the keyless migration | (a) Keep it, still using RBAC authorization, for any third-party secret that comes up later, and document that it is empty on purpose. (b) Retire it. |

## D1 correction — the actual admin posture (2026-09-21)

**D1 originally described the exception as "keep subscription Owner."** Read from
`az role assignment list --assignee <gerard> --all` on 2026-09-21, the standing
access is broader:

| Role | Scope | Note |
|---|---|---|
| Owner | subscription `343a8a7e-…` | what D1 described |
| **Owner** | **management group `Non-Prod`** | not previously documented |
| **Contributor** | **management group `e0249b00-…`** — the tenant root | not previously documented |
| Foundry User | subscription | inherits to `aif-dev-wus-01`; how `m7_orchestrator.py` authenticates keylessly today. **Superseded 2026-09-22:** the subscription-scope grant was removed before M10's probes (`phase2-orientation.md` Backlog). Gerard now holds Foundry User at the **account** scope (`aif-dev-wus-01`, row 2), which is what `az role assignment list --all` showed on 2026-09-30. |
| Storage Blob Data Contributor | `stgeostewus301` (portfolio prod) | outside this model's scope |
| Key Vault Secrets Officer | `kv-geoste-prod-wus3-01` (portfolio prod) | outside this model's scope |
| Storage Blob Data Contributor + Storage Blob Delegator | `stiipdevwus01` | row 3, plus the Delegator grant |

*(Added 2026-10-01, Claude:)* the table above, read on 2026-09-21, does not list
**Search Index Data Reader** and **Search Index Data Contributor** on
`srch-iip-dev-wus-01`, nor **Storage Queue Data Reader** on the two queues
(row 18, added 2026-09-25). Both Search roles are documented under "Deliberately
given nothing" (the M5 scripts), and all of them showed in `az role assignment
list --all` on 2026-09-30. Neither is wider than what's above. This note is
about completeness, not exposure.

*(Added 2026-10-30, Claude; Gerard ran every command and made both decisions:)*
**User Access Administrator at root scope `/` was found and removed.** It was in
none of the records above. `az role assignment list --include-inherited`
on `srch-iip-dev-wus-01` showed it during the Oct 30 lab. It was created
2026-10-08 15:53:34Z by Gerard's own account (assignment
`1207cba2-…`). Why (Gerard): he elevated to delete
unused subscriptions, which needs Owner on each one, and his account didn't hold
it there. It was a self-directed cleanup, done outside a session, so nothing
recorded it, and the toggle was left on. *(Corrected 2026-10-30, Gerard: this
line first said "to manage some users", and carried a guess by Claude linking it
to the Oct 8 AzSvcAdmin cleanup. Both are withdrawn.)* Removed on 2026-10-30 by setting Entra ID > Properties >
**Access management for Azure resources** to **No** (it read Yes). Verified at
14:21 Phoenix: `az role assignment list --role "User Access Administrator"
--scope "/"` returns nothing. The standing admin posture is back to the D1 table
above. A follow-up check of Gerard's subscription-level roles on all four
subscriptions he can see found none created on Oct 8, and all four still
Enabled: the cleanup the elevation was meant for didn't happen. The two
non-lab subscriptions where he holds Owner held it before Oct 8, and are outside
this model's scope (STATUS.md, Oct 30 entry). **Going forward (Gerard):** he won't elevate again without reporting it in the
session. *(Claude's suggestion, not yet his decision: turn it off in the same
session it's turned on.)*

**Two of those are wider than subscription Owner.** Management-group Owner covers
every subscription under `Non-Prod`, and root-level Contributor reaches the whole
tenant.

**Nothing was changed.** For a lab with one administrator this access is
reasonable and the alternative — PIM, or day-to-day Contributor with a break-glass
Owner — is explicitly out of scope per D1(b). **The correction is to the
documentation, not the permissions.** The reason it matters: this page is resume
material, and a governance document that understates the privilege it exists to
disclose is worse than one that does not mention privilege at all. The point of
writing D1 down was to show the exception was deliberate; that only holds if the
exception described is the one actually held.

**Not on the Phase 2 Backlog as work.** There is nothing to do beyond this
section. The one related backlog item — removing the subscription-scope
`Foundry User` grant after M10 — is a narrowing that principle 2 calls for, and is
tracked separately in `phase2-orientation.md`.

## Open questions that affect this model

These are not waiting on Gerard today. They are recorded here so they are
not lost, and each one says when it gets acted on.

- **Event Grid–based blob trigger and inbound restrictions. This needs
  Gerard's decision at the networking design step, which comes before any
  private endpoint is built.** Microsoft
  Learn says this trigger does not work with inbound access restrictions on
  the Function, unless events are delivered using a managed identity. That
  choice changes the networking design (private endpoints), so it has to be
  settled before the Function's inbound access is locked down.
- **Migration order. This is a build-time rule, and no decision is
  needed.** Assign every role in this table first, migrate the
  scripts to keyless, and re-run the acceptance test. Only then set
  `disableLocalAuth` on the Foundry account and turn off shared-key access
  on storage. Doing it in any other order breaks the key-based scripts
  mid-migration.

## VERIFY ledger (M11's done-when)

M11's done-when includes "the VERIFY rows are recorded as confirmed or changed".
Every VERIFY this page raised, in one place (Claude, 2026-10-01, from the dated
records below and in `m11-prep.md`):

| Item | Outcome | When, and the evidence |
|---|---|---|
| Row 4: Foundry User covers Vision Read and direct model calls | **Confirmed** | 2026-09-22 (probes), and in production 2026-09-24: first light, the Function called all three tools |
| Row 5: container-scoped Blob Data Reader enough to read the upload | **Confirmed** | 2026-09-24, first light. The question changed shape: D-M11-1 (b) has no blob trigger |
| Row 16: the poison path | **Confirmed** | 2026-09-25: poison after `maxDequeueCount` 2 |
| D4: built-in authentication on Flex Consumption | **Confirmed** | 2026-09-30: deployed, and a non-admin signed in to the results page |
| Row 10: group assignment | **Confirmed, as designed** | 2026-10-07, P2 trial day 1: group assigned, direct row deleted; AADSTS50105 with neither path (sign-in log 17:43:23Z, error 50105, Correlation ID `6a3aaa06-6190-441f-a6da-3f60416c8cdf`), the results page as a group member (sign-in log 17:53:18Z, Correlation ID `f3e78331-3d8e-421d-95dd-14383249ccc5`). Interim direct assignment 2026-09-30 to 2026-10-07 |
| Row 10: after the P2 trial | **Tested, then switched back to direct** | 2026-12-21, trial `Suspended`: the existing group assignment still allowed sign-in (Correlation ID `33115295-5b1a-4e16-93ea-f104e4288ae7`); direct assignment restored, group row deleted, re-test passed (Correlation ID `13074a87-dda1-414f-9cd2-283630c8d7bf`). `Deleted` state not tested |

## Sources (Microsoft Learn, 2026-09-16)

- Role-based access control for Microsoft Foundry (built-in roles, minimum
  assignments)
- Use identity-based connections with Azure Functions; Azure Functions
  storage considerations (Flex Consumption); Blob storage trigger
- Disable local authentication in Foundry Tools
