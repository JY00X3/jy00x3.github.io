---
title: "How Missing Authorization on Private Board Activity Logs Exposed Restricted User and Project Data"
date: 2026-12-16
categories:
  - Bug Bounty
tags: [broken-access-control, authorization, api-security, idor, access-control, information-disclosure, web-security]
image:
  path: /assets/private_board_logs/cover.png
---

## Introduction

Private boards are supposed to be a hard boundary. If a user is not a member, the application should behave as if the board's contents and history do not exist for them. During testing of a collaboration platform, I found a case where that boundary held in the user interface but failed on the API endpoints behind the activity log.

The affected feature was the board activity log, the timeline that records changes such as renames, item creation, column updates, and membership-related events. In the browser, a low-privileged viewer account that had not been invited to a private board was correctly blocked with an access denied message. When I replayed the activity-log requests with that same viewer's authenticated session, the API returned the private board's historical records.

This writeup documents how I confirmed the restriction, mapped the normal workflow, identified the missing authorization check, and validated the exposure. The affected platform, endpoints, identifiers, and response fields below are anonymized or simplified to protect the target and its users.

![Platform documentation describing private board access restrictions](/assets/private_board_logs/1.png)

*Platform documentation confirming that private boards are restricted to authorized members and that non-members should not have access to board data.*

![Private board access denied in the user interface](/assets/private_board_logs/2.png)

*The application interface blocking a non-member viewer from accessing the private board.*

## Understanding the Application Behavior

The application supported boards for organizing work items. Boards could be configured as private, meaning only authorized members were expected to access them. Within the same organization, different roles existed, including an administrative account that could manage boards and a viewer account with lower privileges.

The activity log was the audit-style view for a board. Based on the behavior I observed, it recorded events such as:

- Board name changes.
- Item creation.
- Item name changes.
- Column value updates.
- User assignment and ownership-related events.
- Subscription and unsubscription events.

For a private board, all of this history should be treated as board-scoped sensitive data. A viewer who is not a board member should not be able to read it, enumerate it, or infer activity from it.

## Identifying the Security Restriction

The first check was straightforward. I signed in with an administrative account, created a private board, and added sample content. Then I signed in with a viewer account from the same organization that had not been invited to that board.

When the viewer tried to open the private board through the interface, the application blocked access with a clear message indicating that the board was private and only members could access it. That confirmed the intended security boundary: non-members were not authorized to view the board.

*The same restriction was confirmed from the non-member viewer session: the board remained inaccessible through the normal interface.*

The question was whether the same restriction existed on the backend endpoints that served the activity log data.

## Mapping the Application Workflow

To understand the normal workflow, I used the administrative account that legitimately owned the private board and opened the board's activity log. The browser issued authenticated requests to board-scoped activity endpoints.

At a high level, the workflow looked like this:

```text
Admin opens private board
        |
        v
UI requests activity-log records
        |
        v
UI requests new-activity count
        |
        v
Server returns board activity data
```

I then created a small amount of normal activity so the log would contain meaningful events:

1. Renamed the board.
2. Created items.
3. Renamed an item.
4. Changed column values.
5. Added a user-related value to a person field.
6. Added and removed a board member/subscriber.

This gave me a known baseline: if the viewer could retrieve these records, the response would be easy to validate against actions I had just performed.

*After these actions, the board activity log contained a known baseline of events that could be used to validate any unauthorized response.*

## Analyzing the Requests

I intercepted two requests used by the activity-log feature. The examples below are anonymized representations of the observed requests. I removed identifying hostnames, cookies, tokens, tracing headers, browser metadata, and organization-specific values, and I generalized the endpoint paths because the original route structure could identify the target.

### Request 1: Retrieve Activity Log Records

```http
GET /api/boards/{BOARD_ID}/activity-log?start_index=0&per_page=50 HTTP/2
Host: app.example.target
Cookie: <REDACTED_SESSION>
Accept: application/json
```

Relevant request elements:

- **HTTP method:** `GET`
- **Resource scope:** the board identifier supplied in the request path/context.
- **Pagination parameters:** `start_index` and `per_page` controlled the returned page of events.
- **Authentication:** the request relied on the authenticated session cookie.

### Request 2: Retrieve New Activity Count

```http
GET /api/boards/{BOARD_ID}/activity-log/new-events-count HTTP/2
Host: app.example.target
Cookie: <REDACTED_SESSION>
Accept: application/json
```

This second request returned a small JSON object containing the number of new activity events for the board. It was a separate endpoint, but it exposed board-scoped information and needed the same authorization check.

The important observation was what the requests did not contain: there was no indication in the client-side flow that the viewer had been granted board membership. The browser-side restriction appeared to be enforced before these requests were issued. That made the backend endpoints good candidates for a direct authorization test.

## Identifying the Vulnerability

The weakness was a missing server-side authorization check on board activity-log endpoints.

The application already knew the board was private and correctly blocked non-member access in the UI. However, the activity endpoints still returned data when the request was authenticated as a viewer who was not authorized to access that board.

The security assumptions being violated were:

- **Board membership is required for private board data.** A non-member viewer should not be able to read board history.
- **UI enforcement is not access control.** Blocking the page in the browser does not protect the underlying API.
- **All related endpoints must enforce the same policy.** The event list and the new-event count endpoint both exposed board-scoped information.

I did not need to tamper with object ownership fields or escalate privileges inside the request body. The test was simpler: keep the target board identifier unchanged, replace the administrative session with the non-member viewer session, and replay the requests.

## Exploitation and Validation

The reproduction steps were:

1. Create a private board with an administrative account.
2. Confirm that a viewer account in the same organization is not a member of that board.
3. Confirm that the viewer is blocked by the private-board UI.
4. Generate activity on the private board as the administrator.
5. Capture the activity-log and new-event-count requests.
6. Replace the administrative session with the viewer's authenticated session.
7. Replay both requests against the same private board identifier.
8. Compare the returned records with the actions previously performed.

The modified request was materially the same as the original, except for the authenticated session. This is the key point: the viewer did not gain access through a special parameter. The server simply returned private-board data without verifying that the viewer was allowed to access the board.

```http
GET /api/boards/{BOARD_ID}/activity-log?start_index=0&per_page=50 HTTP/2
Host: app.example.target
Cookie: <REDACTED_VIEWER_SESSION>
Accept: application/json
```

The server responded with `200 OK` and returned a JSON body containing activity records. The new-event-count endpoint also returned `200 OK` with a count value.

*The viewer-session response returned the same class of private-board activity records, confirming that the endpoint did not enforce board membership.*

## Evidence of Unauthorized Disclosure

The returned records were not limited to harmless counters. They exposed historical board activity, item metadata, user-related events, and in one case a user's email address.

The JSON examples below are simplified and anonymized representations of the relevant response patterns. I removed direct identifiers, tokens, trace values, infrastructure headers, and other target-specific metadata.

### Board and Item Activity

The response included board rename, item creation, item rename, and column update events:

```json
{
  "kind": "board_renamed",
  "entity": "board",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "previous_name": "New Board",
    "new_name": "Project Board"
  }
}
```

```json
{
  "kind": "item_created",
  "entity": "item",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_id": "<ITEM_ID>",
    "item_name": "Item 4",
    "group_name": "Group Title"
  }
}
```

```json
{
  "kind": "item_renamed",
  "entity": "item",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_id": "<ITEM_ID>",
    "column_title": "Name",
    "previous_value": "Item 4",
    "new_value": "Item 4 Updated"
  }
}
```

```json
{
  "kind": "column_value_updated",
  "entity": "item",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_id": "<ITEM_ID>",
    "item_name": "Item 2",
    "column_title": "Status",
    "new_value": "Stuck"
  }
}
```

These records confirmed that a non-member viewer could retrieve private board history and see how items changed over time.

### User-Related Events

The response also exposed user-related activity. For example, adding an owner or subscriber produced records containing the affected board/item and the associated user identifier:

```json
{
  "kind": "owner_added",
  "entity": "item",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_id": "<ITEM_ID>",
    "item_name": "Item 1",
    "affected_user_id": "<USER_ID_B>"
  }
}
```

```json
{
  "kind": "unsubscribed",
  "entity": "board",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_name": "Project Board",
    "affected_user_id": "<USER_ID_C>"
  }
}
```

Even when a record did not include an email address, the user identifier and board context still exposed private membership/activity metadata.

### Person Field Exposure

The most sensitive record was a column update for a person-type field. The returned event included the selected user's email address and internal identifier:

```json
{
  "kind": "column_value_updated",
  "entity": "item",
  "created_at": "<TIMESTAMP>",
  "data": {
    "board_id": "<BOARD_ID>",
    "item_id": "<ITEM_ID>",
    "item_name": "Item 1",
    "column_title": "Person",
    "column_type": "person",
    "value": {
      "persons": [
        {
          "id": "<USER_ID_B>",
          "email": "<REDACTED_EMAIL>"
        }
      ]
    }
  }
}
```

This is the point where the issue moved beyond board metadata. The viewer was not only learning that private work existed; they were also receiving user-linked data that should have been restricted to authorized board members.

*The most sensitive record was the person-field update, which exposed a selected user's email address and internal identifier in the returned event data.*

### Aggregated Metadata and Count Endpoint

The main activity-log response also included aggregated metadata, such as total hits, event counts by column/group, and user identifiers associated with the returned activity. Separately, the new-events-count endpoint returned:

```json
{
  "count": 10
}
```

The count response is small, but it still confirms the presence of board activity and should be subject to the same authorization check.

## Technical Impact

The confirmed impact is unauthorized read access to private board activity data.

A non-member viewer could retrieve:

- Board and item names.
- Historical changes to board and item properties.
- Column update history.
- User-related events such as ownership/subscription changes.
- Internal user identifiers associated with activity records.
- An email address exposed in a person-field update event.
- Aggregated activity metadata and new-event counts.

The practical consequence depends on how the target organization uses private boards. At minimum, it exposes private project activity to someone who was explicitly denied board access. In a more sensitive workflow, it can also reveal who is assigned to work, which items are being tracked, when changes happened, and contact information for users referenced in board fields.

I did not validate write access, account takeover, or cross-organization access. The evidence supports unauthorized disclosure of private board activity and related metadata.

## Root Cause Analysis

The root cause was missing object-level authorization on the activity-log endpoints.

The frontend appears to have enforced the private-board restriction, but the backend did not consistently apply the same rule to the endpoints that returned activity records and event counts. As a result, any authenticated user who could reach the endpoint and supply a target board identifier could retrieve data for a board they were not authorized to view.

Contributing factors include:

- **Missing server-side authorization:** the API did not verify board membership before returning records.
- **Inconsistent enforcement across endpoints:** the UI and the data endpoints did not share the same effective access control.
- **Sensitive audit data returned by default:** user identifiers and email-bearing person-field values were included in activity records without an additional authorization boundary.
- **Reliance on client-side restriction:** the private-board message in the UI created the appearance of protection, but it did not protect the API.

## Remediation

The fix should be applied on the server, not in the interface.

1. **Enforce board authorization on every activity endpoint.** Before returning activity records, aggregated metadata, or new-event counts, verify that the authenticated user is a member of the target board or otherwise explicitly authorized.
2. **Use a shared authorization service.** The same board-access check should be reused by UI-backed endpoints, exports, counters, and audit/log APIs.
3. **Deny by default.** If board membership or permission cannot be proven, return an authorization error without leaking whether records exist.
4. **Minimize sensitive fields in audit responses.** Person-field events should not expose email addresses or unnecessary user details unless the requester has a clear need and authorization to see them.
5. **Add regression tests for broken access control.** Test private-board access with non-members, viewers, removed members, and users from the same organization who lack board access.
6. **Audit related endpoints.** Any endpoint that accepts a board identifier and returns history, comments, exports, counters, or metadata should be reviewed for the same missing check.

## Lessons Learned

This issue was a good reminder that access control has to be proven at the data layer, not inferred from the UI. The browser already told me the board was private. That message was useful, but it was not the security control. The real test was whether the API would still answer when the wrong user asked directly.

It also shows why audit logs deserve the same protection as primary objects. Teams often focus authorization testing on the main CRUD endpoints for a resource, while history, counters, exports, and activity feeds get less attention. Those secondary endpoints often contain exactly the information an attacker wants: who did what, when they did it, and which objects exist.

Finally, the most sensitive data in this case was not the board name alone. It was the combination of private activity, user identifiers, and a person-field email address in the same unauthorized response. When assessing impact, it is worth reading the full record structure, not just the first field that proves access.

## Conclusion

A private-board restriction in the interface is only effective if the backend enforces the same rule. In this case, activity-log endpoints returned private board history to an authenticated viewer who was not a board member. The response exposed board and item changes, user-related events, aggregated metadata, and a person-field record containing a user's email address and identifier.

The fix is straightforward: apply consistent server-side authorization to every board-scoped activity endpoint and avoid returning unnecessary personal data in audit records. For defenders, this is a reminder to test the quiet endpoints around a protected object, not just the page that displays it.
