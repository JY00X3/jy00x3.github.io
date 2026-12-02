---
title: "How Two API Logic Flaws Can Lead to Significant Revenue Leakage in SaaS Platforms"
date: 2026-12-02
categories: [Bug Bounty, Web, API Security, Business Logic]
tags: [business-logic, api-security, subscription-bypass, feature-restriction, parameter-manipulation, authorization]
image:
  path: /assets/saas-business-logic/cover.jpg
---

## Introduction

Most subscription-based products enforce their pricing tiers in more than one place, but not always in the places that matter. During an assessment of a SaaS platform, I found two cases where a paid feature was blocked in the interface and then accepted by the API without any check against the account's plan. Neither issue required a clever payload. Both came down to reading a serialized request parameter carefully and adding one property the frontend never sent.

This writeup covers the two findings separately, then compares them, because the underlying mistake is the same: the server treated a client-supplied object as authoritative instead of validating it against what the account was entitled to.

A note on the examples: endpoint paths, object identifiers, and user identifiers below are anonymised. I have kept the parameter names because they carry the technical point. Where a request is shown, it is a representation of the observed traffic, not a verbatim capture.

## Understanding the Subscription Restrictions

The application offered a free tier alongside paid plans, and the difference was visible throughout the product. Two restrictions were relevant here.

The first concerned shared links. Links could be shared externally, and paid accounts could protect a link with a password. On the free tier, the option simply was not present in the sharing interface.

The second concerned view permissions. The product let users create saved views over their data in three modes:

- **Collaborative** — visible to other members of the workspace.
- **Personal** — restricted to the creating user.
- **Locked** — restricted and frozen against further edits.

As observed during testing, Collaborative views were available on the free tier, while Personal and Locked views were reserved for the paid team plan:

| View mode | Plan required |
| --- | --- |
| Collaborative | Free |
| Personal | Team |
| Locked | Team |

Both restrictions were enforced consistently in the UI. The password field was absent for free accounts, and the Personal and Locked options were disabled with an upgrade prompt. What interested me was whether the corresponding API calls were making the same decision.

![Feature restriction]({{ '/assets/saas-business-logic/password-protection/1.png' | relative_url }})

![Feature restriction]({{ '/assets/saas-business-logic/password-protection/2.png' | relative_url }})

*The password option is missing for a free-tier account, with the paid alternative promoted in its place.*

## Finding One: Shared-Link Password Protection Bypass

The sharing panel allowed a set of per-link settings: whether the link could be exported, whether it was active, and similar flags. Changing any of them issued an update request to the sharing API.

I configured a share link with the settings available to my free-tier account and captured the request. The body was not a flat form submission. It carried a serialized JSON parameter whose value was itself an object describing the share-link properties to update. Reduced to its structure, it looked like this:

```json
{
  "shareId": "<REDACTED_ID>",
  "updatedShareObjProps": {
    "canBeExported": false
  }
}
```

The name `updatedShareObjProps` suggested the server would merge the supplied properties into the stored configuration for that share. That pattern is convenient to implement and dangerous to expose: whatever keys appear in the object may end up applied, whether or not the caller's plan allows them.

The password property was the obvious test. The interface never offered it to me, but the backend's data model clearly supported it, since paid accounts used the same share object. So I added it:

```json
{
  "shareId": "<REDACTED_ID>",
  "updatedShareObjProps": {
    "canBeExported": false,
    "password": "<REDACTED_TEST_VALUE>"
  }
}
```

The update was accepted and the response indicated success. That alone proves very little — plenty of APIs return a success envelope while silently discarding unknown fields. The meaningful test was whether the stored state had actually changed.


## Mapping the API Workflow

Before modifying anything, I mapped the full sequence: create the share link, adjust its settings from the interface, then load the link as an unauthenticated visitor would. Mapping the legitimate flow first matters, because it establishes which request owns which piece of state. In this case the settings update was the only call that wrote to the share configuration, which narrowed the search to a single request.

The anonymised endpoint is shown below. The real path has been replaced, and the identifier is a placeholder:

```http
POST /api/views/{VIEW_ID}/share-settings
Content-Type: application/json

{
  "shareId": "<REDACTED_ID>",
  "updatedShareObjProps": { ... }
}
```

The browser sent the serialized object inside a single parameter rather than as top-level JSON fields. This is a common pattern in applications that evolved from form-encoded requests, and it is easy to skim past when you are reading a proxy history quickly. It also means server-side validation, if any, is happening after a deserialization step — a place where type expectations and allow-lists often go missing.

## Analyzing the Request Parameters

Three details stood out.

First, `shareId` scoped the operation to a specific share object. That is an authorization boundary in its own right: the server needs to confirm the caller owns or administers that share before writing to it. I was operating only on a share I had created, so ownership was not in question here.

Second, `updatedShareObjProps` was a free-form object from the client's perspective. Nothing in the request declared which properties were permitted. If the server iterated over the object's keys and assigned them to the stored record, any key the data model recognised would be written.

Third, `canBeExported` was a boolean the UI toggled. It was present only because I had interacted with that control. There was no visible schema or version field, which suggested the server was tolerant of arbitrary shapes.

The hypothesis followed directly: if the update handler merges properties without checking the plan, then adding a property the UI withholds should persist it. The password property was the cleanest candidate because its effect is externally observable — either the link asks for a password or it does not.

*The same request with the password property added to the serialized object. No other part of the request changed.*

## Validating the First Finding

I sent the modified request, received a success response, and then did the part that actually matters: I opened the share link in a clean browser session with no cookies for the application.

The link presented a password challenge. Entering the configured value granted access to the shared content, which is the behaviour paid accounts receive. The feature was not merely acknowledged by the API; it was live on the public-facing link.

![Feature restriction]({{ '/assets/saas-business-logic/password-protection/3.png' | relative_url }})

*Reloading the share link in a fresh session produces a password prompt, confirming the setting persisted server-side.*

This distinction between a successful response and a verified outcome is worth stating plainly. A 200 response tells you the request was understood. It does not tell you the write occurred, that it survived serialization, or that the read path honours it. In subscription-logic testing the read path is the whole point, because a flag stored but never consulted has no security or business consequence. Reloading the link exercised the actual enforcement point.

I did not treat the response body as proof, and I would not recommend it. Treat the status code as a hint and the downstream behaviour as the evidence.

## Finding Two: Personal View Creation Bypass

The second restriction lived in view creation. The interface asked which mode the new view should use and disabled Personal and Locked for my plan, leaving Collaborative as the only selectable option.

![Restricted subscription option]({{ '/assets/saas-business-logic/personal-grid/1.png' | relative_url }})

*The mode selector with Personal and Locked disabled for a free-tier account.*

![Restricted subscription option]({{ '/assets/saas-business-logic/personal-grid/2.png' | relative_url }})

*Selecting a restricted mode surfaces an upgrade prompt rather than allowing creation.*

The workflow was straightforward: start creating a view, which duplicates an existing view's configuration into a new object, and capture the creation request. The body again carried a serialized JSON parameter describing the new view:

```json
{
  "tableId": "<REDACTED_ID>",
  "name": "Grid 3",
  "type": "grid",
  "copyFromViewId": "<REDACTED_ID>",
  "copyMode": "new",
  "personalForUserId": null,
  "lock": null
}
```

This representation is anonymised, but the shape is faithful to what the client sent. `personalForUserId` was null for a collaborative view, and `lock` was null because the view was not locked.

## Mapping the View Creation Workflow

I repeated the creation several times to confirm which fields were stable and which changed with my choices. `name`, `type`, and `copyFromViewId` varied with the source view and the label I typed. `copyMode` stayed constant for a fresh copy. The two fields that encoded the mode — `personalForUserId` and `lock` — were the interesting ones, because they map directly onto the paid restrictions.

The copy operation also implied a source-view read. The server had to load the referenced view to duplicate it, which meant ownership of the source mattered. `tableId` scoped the new view to a container.

## Analyzing the Ownership Parameters

The hypothesis was that `personalForUserId` determined whether the resulting view was personal, and that the server would accept a non-null value if I supplied my own user identifier. For a collaborative view the field was null; for a personal view it would presumably hold the owner.

The first attempt replaced the null with my own user identifier and left everything else unchanged. The request was accepted, but the resulting view did not behave as a personal view. Rather than guessing at the cause, I looked at what the client sent when the paid path was exercised — the difference was an additional model identifier parameter, absent from the collaborative request.

Adding that parameter alongside the populated owner field produced the modified request:

```json
{
  "tableId": "<REDACTED_ID>",
  "name": "Grid 3",
  "type": "grid",
  "copyFromViewId": "<REDACTED_ID>",
  "copyMode": "new",
  "personalForUserId": "<REDACTED_USER_ID>",
  "modelId": "<REDACTED_ID>",
  "lock": null
}
```

I am deliberately not assigning a meaning to `modelId`. It appeared to be required for the personal-view code path to resolve correctly, but I did not verify what it references internally, and speculation would add nothing useful. The observable fact is that the combination of a populated owner field and this additional identifier was accepted, while the owner field alone was not sufficient.


## Validating the Second Finding

The modified request succeeded, and the new view appeared in the interface with the Personal designation rather than as a collaborative view. Its behaviour matched the personal mode: it was presented as owned by my account and separated from the collaborative view list.

![Restricted subscription option]({{ '/assets/saas-business-logic/personal-grid/5.png' | relative_url }})

*A view created on a free-tier account carrying the Personal designation that the plan does not include.*

I want to be precise about what this does and does not demonstrate. It demonstrates that a plan-gated view type could be created by a free-tier account through direct API manipulation. It does not demonstrate that I could read another user's personal view, impersonate another user, or reach data outside my own workspace. I populated the owner field with my own identifier, and I verified the result only within my own account. Claims of cross-tenant access would need separate evidence, which I did not have.

## Comparing Both Findings

The two issues look different on the surface — one adds a property to an existing object, the other populates an ownership field plus a supporting identifier — but the failure mode is identical.

In both cases the frontend decided whether to render a control based on the account's plan. The backend accepted the write without re-deriving that decision. The client was, in effect, the entitlement enforcement layer, and the client is entirely under the attacker's control.

There is a subtle difference in what the server trusted. In the first finding, it trusted the *set of properties* in an update object. In the second, it trusted the *semantic fields* that determine the view's mode and owner. The first is an over-posting problem; the second is a missing validation of a requested resource type against the caller's plan. Fixing one pattern does not automatically fix the other, which is why both are worth reporting separately.

## Root Cause Analysis

Three contributing factors explain both findings.

**Plan checks were implemented in the presentation layer.** The interface queried the account's plan and hid or disabled controls accordingly. That is reasonable UX, but it cannot be the only control. Any restriction that affects stored state or billable functionality has to be enforced where the state is written.

**The write handlers merged client-supplied objects without an allow-list.** `updatedShareObjProps` was treated as a bag of properties to apply. A strict allow-list of fields permitted for the caller's plan would have rejected the password property outright, regardless of what the UI offered.

**Entitlement was not evaluated at the point of mutation.** The share update and view creation handlers did not appear to consult the account's plan before writing. Authorization and entitlement are separate questions — one asks whether you may act on this object, the other asks whether your plan includes this capability — and both need answering before a database write.

It is worth noting that neither issue is an access-control bypass in the classic sense. I was not reaching objects belonging to other users. I was reaching functionality my account was not paying for. That distinction matters for severity, and it is also why these bugs often survive review: they do not look like an IDOR, so nobody tests them like one.

## Security Impact

The primary impact is against the vendor's monetization model rather than against user data. A free account could obtain paid capabilities: password-protected sharing, and personal or locked view modes. At scale, that is direct revenue leakage, and it undermines the plan structure the product is sold on. Password protection in particular is often marketed as a security feature, so a free-tier user relying on a restriction that the vendor believes is enforced could also hold inaccurate expectations about how the product behaves.

For the first finding, the supplied assessment was **4.3 Medium**:

```text
CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:N
```

That vector reflects a network-reachable issue requiring a low-privileged authenticated account, with no user interaction, limited integrity impact, and no confidentiality or availability impact. It is a reasonable fit: the attacker must already hold a free account, and the demonstrated effect is unauthorised configuration of a feature rather than disclosure of other users' records.

I have not assigned a numeric score to the second finding, because no formal assessment was produced for it. Qualitatively it sits in a similar band: authenticated, low complexity, no user interaction, and impact limited to plan-tier enforcement and stored configuration within the attacker's own workspace. Its business consequence may be slightly higher, since personal and locked views are a headline paid capability, but I would not inflate a score without evidence of broader impact.

## Remediation

The fixes are not exotic, but they need to be applied at the right layer.

1. **Enforce entitlement server-side.** Every plan-gated capability should be checked in the handler that performs the write, using the account's plan as loaded from the database — not a value supplied by the client.
2. **Validate each restricted property against the plan.** When a property such as a share password is submitted, the handler should confirm the caller's plan includes that capability before applying it.
3. **Replace free-form merging with explicit allow-lists.** Define the exact properties each endpoint accepts, reject unknown keys, and vary the allow-list by plan where necessary.
4. **Validate view ownership and requested view type.** A view creation request should confirm that the requested mode is permitted for the caller's plan and that the caller may read the source view being copied.
5. **Never trust client-controlled feature flags.** Any boolean or identifier that influences billing, permissions, or visibility must be derived server-side.
6. **Perform authorization and entitlement checks before mutation.** Check first, write second. Validating after the database has been updated leaves a window and complicates rollback.
7. **Add automated tests for restricted tiers.** Exercise the API directly as a free-tier account against every paid feature, asserting rejection — not just that the UI hides the control.
8. **Test backend behaviour independently of frontend controls.** Treat the interface as one client among many. Mobile apps, older clients, and direct API calls all reach the same handlers.

## Lessons Learned

The most reusable lesson is mechanical: read serialized parameters properly. In both findings the decisive information was inside a JSON blob stored as a single request parameter, which is easy to skim in a proxy history and easy to overlook when you are scanning for obvious fields. Once you recognise the pattern, the question "what else could go in this object?" follows naturally.

The second lesson is about where to look for subscription bugs. Feature gating is usually tested by trying to click a disabled button. That tests the frontend, which was working correctly in both cases. The productive question is what request the enabled path would send, and whether the API will accept that request from an account that should not be allowed to send it.

The third is evidentiary discipline. An accepted request is a lead. A feature that works after a reload, in a fresh session, is a finding. In both cases I confirmed the outcome through the read path rather than trusting the response, and in the second case I explicitly bounded the claim to what I could observe in my own account.

## Conclusion

Two paid features in the same application were gated in the interface and unguarded in the API. Adding a property to a serialized update object enabled password protection on a share link. Populating an ownership field and including a supporting identifier produced a Personal view on a free-tier account. Neither required bypassing authentication, and neither involved another user's data.

The common root cause is a server that trusted the client to decide what the account was entitled to. Subscription enforcement is authorization logic, and it belongs next to the data it protects — not in the code that decides which button to draw.
