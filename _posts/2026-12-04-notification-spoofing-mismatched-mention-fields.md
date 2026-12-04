---
title: "When Mentions Lie: Breaking Cross-Organization Trust Through Notification Logic Flaws"
date: 2026-12-04
categories: [Bug Bounty, Web, API Security, Broken Access Control]
tags: [broken-access-control, notification-spoofing, cross-tenant, api-security, input-validation, business-logic, cwe-863]
image:
  path: /assets/mention-spoofing/cover.png
---

## Introduction

Mention systems look deceptively simple from the outside. A user types `@` followed by a name, selects a person from a dropdown, and the platform renders a clickable mention. Behind that single interaction, however, several independent pieces of data are usually involved: the HTML that gets displayed, the link that the mention points to, and the list of users who should receive a notification.

In a well-built system these three representations describe the exact same identity. In the target application I was testing, they did not have to. The endpoint that creates a post accepted the rendered mention markup and the notification recipient list as two separate, independently client-controlled inputs, and it never reconciled them. That gap allowed a standard low-privilege member to make a notification arrive at a user who was not visibly mentioned, to point a displayed mention at a different profile, and to trigger fully formed notifications from posts that contained no visible content at all.

This article documents the investigation: how the normal mention workflow behaves, where the server's trust assumptions broke down, how the behavior was reproduced and validated, and how the underlying weakness can be fixed. Two behaviors were reproduced directly. A third — cross-organization mention — is included because it underpins the title, but it is explicitly marked as **not yet reproduced** and must be confirmed before publication. The finding is best classified as a broken access control / cross-field consistency problem rather than a memory-safety or injection issue: the security boundary being bypassed is the platform's own mention and notification authorization model.

## Understanding the Application Behavior

The target is a collaboration platform organized around workspaces and board-style items. Users with a standard member role can open an item, write a post ("update"), and mention colleagues inside that post. Mentioning someone is expected to do two things:

1. Render an inline, clickable reference to the mentioned user.
2. Deliver a notification to that same user so they know they were referenced.

From a permissions standpoint, the interesting constraints are:

- Members can create posts on boards they can access.
- Mentions are intended to reference users who are relevant to that board or workspace.
- A notification should represent a genuine mention of the recipient.

At the UI level, all of this appeared to work correctly. The composer rendered mentions, the dropdown only showed plausible users, and notifications arrived for normal posts. Nothing in the visible interface suggested that the display layer and the delivery layer were anything other than a single, consistent operation.

That visible consistency is exactly what made the API behavior worth examining. Front-end restrictions only tell us what the client chooses to send, not what the server is willing to accept.

## The Two Data Flows Behind a Mention

Capturing a normal post revealed that a mention is not transmitted as one atomic object. Instead, two distinct fields travel in the same request:

- **`post[body]`** — an HTML fragment that describes what the reader sees. A mention inside it appears as an anchor element carrying a `data-mention-id`, a `data-mention-type`, and an `href` pointing at the user's profile.
- **`mentions`** — a separate JSON array of objects of the form `{"type": "User", "id": "..."}`. This list is what drives notification delivery.

Conceptually, the request looks like this:

```json
{
  "post[body]": "<p>Thanks <a href=\"/users/<USER_A_ID>\" data-mention-id=\"<USER_A_ID>\" data-mention-type=\"User\">@User A</a></p>",
  "mentions": [
    { "type": "User", "id": "<USER_A_ID>" }
  ]
}
```

In the legitimate flow, `data-mention-id`, the `href` target, and the `mentions` entry all resolve to the same user. The server, however, treated these as authoritative, independent inputs rather than as views of one underlying fact.

> Note: all hosts, endpoints, identifiers, and payload values in this article are anonymized or illustrative. The production endpoint is not literally `/api/posts/create`, and HTTP examples preserve the technical relationships that matter without reproducing the actual requests.

## Identifying the Security Restriction

The restriction that was supposed to hold is straightforward: the person a reader sees mentioned, the profile the mention links to, and the person who receives the notification should be identical. Additionally, a notification should only be dispatched when there is genuine content to notify someone about.

Neither restriction was enforced server-side. The endpoint did not verify that:

- The user IDs in `mentions` matched the `data-mention-id` embedded in `post[body]`.
- The `href` target of the rendered mention matched the identity being notified.
- Whether the mentioned/tagged user was a member of the organization or had any relationship to the target board or item. The original report states this was not enforced; that claim is the subject of Finding Three and is **not yet independently reproduced**.
- `post[body]` contained meaningful, visible content before a notification was dispatched.

Because these checks were absent, the client could make the displayed mention, the hyperlink destination, and the notification recipient disagree. The display layer and the delivery layer were effectively decoupled.

## Mapping the Application Workflow

Before tampering with anything, I mapped the normal interaction so I had a known-good baseline.

1. A member opens an item on a board they can access.
2. The member opens the post composer and types a message containing a mention.
3. The client resolves the selected user into an anchor element inside `post[body]` and simultaneously adds that user to the `mentions` array.
4. The client submits a `POST` request to the post-creation endpoint.
5. The server persists the post, renders the HTML, and dispatches a notification to each user in `mentions`.
6. Observers reloading the board see the rendered mention; the mentioned user receives a notification.

The important observation from step 3 is that the two representations are assembled independently on the client. If the server simply trusts both, then divergence between them is a matter of what the attacker chooses to send — not a matter of breaking any cryptographic or authorization control.

## Analyzing the API Request

The post-creation request used an HTML-in-JSON body, roughly in this shape:

```http
POST /api/posts/create HTTP/1.1
Host: <TARGET_HOST>
Content-Type: application/json
Cookie: <REDACTED_COOKIE>

{
  "post[body]": "<p>Please review <a href=\"/users/<USER_A_ID>\" data-mention-id=\"<USER_A_ID>\" data-mention-type=\"User\">@User A</a></p>",
  "mentions": [
    { "type": "User", "id": "<USER_A_ID>" }
  ]
}
```

The fields that matter for this investigation are:

| Field | Role | Client-controlled |
| --- | --- | --- |
| `post[body]` | HTML rendered to readers, including mention anchors | Yes |
| `data-mention-id` | Identity encoded inside the rendered mention | Yes |
| `href` | Profile the rendered mention links to | Yes |
| `mentions[].id` | Identity that receives the notification | Yes |
| `mentions[].type` | Object type for the notification target | Yes |

Because every one of these values is attacker-controlled and none is cross-checked against the others, the endpoint accepts internally contradictory posts. That is the crux of the vulnerability.

## The Vulnerability

The core weakness is an improper validation of consistency between related fields (CWE-863 / CWE-284, with input-validation and UI-misrepresentation characteristics per CWE-20 and CWE-451). The server treats two representations of the same event — what is displayed and who is notified — as unrelated inputs.

Two behaviors were reproduced. A third, cross-organization mention, is described but explicitly marked as pending reproduction.

### Finding One: Mention / Notification Target Mismatch

A member can make the rendered mention and the notification recipient refer to different identities. In the reproduced case, `post[body]` rendered `@User A` and its `href` pointed at User A's profile, while the embedded `data-mention-id` was set to a mismatched value and the `mentions` array named a different recipient, User B. The server returned `200 OK` and processed the post without complaint.

The practical effect is that a notification can land on a user who is not visibly mentioned in the post. From the recipient's perspective, the notification implies they were referenced, but the visible mention points at someone else. This enables silent, hard-to-attribute notification targeting and makes the mention system unreliable as a record of who was actually addressed.

![Board post showing @user 1 rendered as a mention while a different account is the notification recipient](/assets/mention-spoofing/01-board-mismatched-mention.png)

![Notification feed of the notified user, showing an @-mention alert even though the visible post does not mention them](/assets/mention-spoofing/02-notification-without-mention.png)

### Finding Two: Notification on Empty Content

Independently, the endpoint dispatched notifications even when `post[body]` contained only non-visible markup such as `<p></p>` or `&nbsp;`. A request with an empty (or whitespace-only) body and a valid `mentions` entry still produced a complete notification to the target.

This lowers the cost of notification abuse to essentially zero visible content and makes large-scale notification flooding straightforward, since each empty post still generates a legitimate-looking notification.

![Intercepted post-creation request with an empty body and a populated mentions array](/assets/mention-spoofing/03-empty-body-request.png)

![Board showing the resulting blank post entry](/assets/mention-spoofing/04-blank-post.png)

![Recipient notification delivered from the empty post](/assets/mention-spoofing/05-empty-content-notification.png)

### Finding Three: Cross-Organization Mention (Reproduction Pending)

The original report states that the endpoint does not validate whether a mentioned user belongs to the organization or has any relationship to the target board. On the same post-creation endpoint, that would let a low-privilege member place a non-member's user ID into `data-mention-id` and have that external identity render as a mention to everyone viewing the board.

> **Status: not yet independently reproduced.** This section is included because it underpins the title, but it must be confirmed against the live application before publication. Do not present it as a confirmed result. If reproduced, it escalates the finding from notification inconsistency to a cross-organization authorization bypass.

Illustrative request shape:

```json
{
  "post[body]": "<p>FYI <a href=\"/users/<EXTERNAL_USER_ID>\" data-mention-id=\"<EXTERNAL_USER_ID>\" data-mention-type=\"User\">@external_user</a></p>",
  "mentions": [
    { "type": "User", "id": "<EXTERNAL_USER_ID>" }
  ]
}
```

To validate: obtain a user ID known to be outside the organization and not a member of the board; submit the request above; then check whether (a) the server rejects it, (b) it renders as inert plain text, or (c) it renders as a live mention and/or delivers a notification to that external account. Only outcome (c) confirms the cross-organization claim. A negative result should be recorded as such and the title reconsidered.

## Exploitation and Validation

### Validating Finding One — Target Mismatch

1. Signed in as a standard low-privilege member with access to at least one board.
2. Identified a display identity and a separate notification recipient.
3. Enabled an intercepting proxy and submitted a normal post to capture the `POST` request.
4. Edited the body so the rendered mention and its `href` pointed at one user, the embedded `data-mention-id` was mismatched, and `mentions` named a different recipient.
5. Forwarded the request; the server returned `200 OK` and did not reject the inconsistency.
6. Reloaded the board as an observer: the post rendered the mention as supplied, with the link pointing at the displayed profile rather than the notified user.
7. Signed in as the intended notification recipient: a notification had been delivered even though that user was not visibly mentioned.

The distinction that matters here is between "the request succeeded" and "the security boundary was actually bypassed." A `200 OK` alone proves the server accepted the payload; the real proof is that the *notified user* differs from the *visible mention*, confirmed from the recipient's own account.

### Validating Finding Two — Empty Content

1. Signed in as a low-privilege member.
2. Captured a normal post-creation request.
3. Set `post[body]` to an empty paragraph / non-breaking space and kept a valid `mentions` entry.
4. Forwarded the request; the server accepted it with `200 OK`.
5. Reloaded the board: a blank or effectively empty post appeared.
6. Checked the recipient's notifications: a full notification had been delivered despite there being no visible content.

The optional next step — replaying the request repeatedly through an intruder-style tool — confirms that the behavior scales into notification flooding without any additional bypass.

### Validating Finding Three — Pending

This behavior was **not** reproduced during the original investigation; the source report asserts it but provides no supporting capture. It is therefore excluded from the confirmed impact and severity below. Treat the section above as a test plan, not evidence.

## Technical Impact

The confirmed impact is an integrity and trust failure in the platform's communication model, not a data-confidentiality breach.

- **Notification spoofing.** A user can cause notifications to be delivered to someone who is not visibly referenced, undermining the reliability of every mention-based notification.
- **Identity misattribution.** The visible mention, its link, and the notified recipient can be made to disagree, enabling social-engineering setups where the displayed context does not match who was actually pinged.
- **Silent targeting.** Because the notified user is not visibly mentioned, the activity is harder for observers to notice or attribute.
- **Notification flooding.** Empty-content posts still trigger notifications, making high-volume, low-visibility spam trivial.
- **Cross-organization spoofing (conditional).** If Finding Three is reproduced, a non-member identity could be rendered inside an organization's board, enabling impersonation or confusion across the tenant boundary. This is potential, not confirmed.
- **No confirmed confidentiality or availability impact.** No data was disclosed, and notification volume does not degrade service availability.

Combined, the confirmed behaviors support silent, hard-to-trace harassment and notification flooding at scale.

## Root Cause Analysis

The root cause is architectural rather than a single missing `if` statement. The endpoint maintains two parallel representations of the same event and trusts both from the client:

1. **Display state is trusted as a source of truth.** The server persists and renders whatever HTML the client supplies rather than deriving mentions from a validated set.
2. **Notification targets are trusted independently.** The `mentions` array is consumed directly for delivery with no reconciliation against the body.
3. **No membership or relationship check.** The report states that mentioned/tagged identities are not validated against the board's or organization's membership; this is examined in Finding Three but not yet confirmed.
4. **No content gate.** Notification dispatch is not conditioned on the presence of meaningful, visible content.

In other words, the application validated *shape* (the request parses) but not *semantics* (the fields describe the same coherent action).

## Remediation

The fix is to collapse the two representations into one server-derived fact.

1. **Derive notifications from validated content.** Do not accept `mentions` as an independent authority. Parse `post[body]` server-side for valid `data-mention-id` values and use that set to drive notifications; ignore or strictly validate any client-supplied `mentions` against it.
2. **Enforce exact equivalence.** Reject requests where the rendered mention text, `data-mention-id`, `href`, and `mentions` do not all reference the same identity.
3. **Validate membership and context.** Before persisting a post or notifying, confirm each mentioned user belongs to the organization and has a relationship to the target board or item. Reject non-members.
4. **Require meaningful content.** After stripping non-visible markup (empty paragraphs, `&nbsp;`, and similar), require non-empty content before dispatching any notification.
5. **Rate-limit notification-triggering requests** per sender/recipient pair to bound the blast radius of any future logic bypass.
6. **Detect divergence.** Alert on requests where `mentions` disagrees with the parsed body mention set, since that pattern is strongly indicative of exploitation and should trigger account-level review.

Items 1 and 2 together remove the underlying flexibility that made the flaw possible; items 3–6 reduce impact and improve detection even if a similar gap reappears elsewhere.

## Lessons Learned

- **A mention is a transaction, not two fields.** Any time a platform stores both "what is shown" and "who is affected," those must be reconciled server-side.
- **A fast `200 OK` proves acceptance, not correctness.** The finding only became real when the *notified* user was shown to differ from the *visible* mention, confirmed from the recipient's account.
- **Empty content is a bypass primitive.** Notification gates that ignore non-visible markup are effectively absent.
- **Low-privilege members are enough.** This did not require an admin role or special entitlement — only the ability to post on one accessible board.
- **Do not let a title outrun the evidence.** Cross-organization impact is plausible from the code path, but it is an assertion until a non-member ID is actually shown to render or notify. Label it accordingly.

## Conclusion

The target application accepted the visual representation of a mention and the notification recipient list as two unrelated, client-trusted inputs. With nothing reconciling them, a standard member could notify a user who was never visibly mentioned, point a displayed mention at a different profile, and trigger full notifications from empty posts. There is no confirmed injection, privilege escalation, or data disclosure; but the integrity of the platform's communication model is broken, and the same missing enforcement enables silent targeting and notification flooding.

Whether the flaw crosses the organization boundary — the premise of the title — depends on the still-unconfirmed Finding Three. If a non-member's identifier renders as a live mention, the impact rises to cross-organization spoofing; if the server rejects or neutralizes it, the title should be retired in favor of a description that matches the confirmed behavior.

The fix is conceptually simple and easy to state: derive the notification recipients from validated, server-parsed content, enforce that every representation of a mention refers to the same identity, validate membership, and never notify on empty content. The value of the finding is the reminder that consistency between related fields is a security control in its own right.

## Severity

- **CVSS 3.1 (formal):** `AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:H/A:N` → **6.5 (Medium)**, preserved from the original report and covering the two reproduced behaviors.
- **Qualitative argument:** the reporter framed the mismatch as Medium–High and the combined behavior as High. That is a qualitative override, not a recalculated CVSS, and is presented separately from the formal score.
- **On Scope (`S:U`):** the attack stays within the same authorization component, but it still constitutes broken access control because it violates the platform's intended rule for who may be mentioned or notified. This wording replaces the claim that "no security boundary is circumvented."
- **Finding Three (cross-org):** excluded from the score until reproduced. If confirmed, re-score upward; `S:C` and elevated impact may then apply.
