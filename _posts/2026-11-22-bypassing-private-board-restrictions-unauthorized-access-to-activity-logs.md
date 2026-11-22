---
title: "Unauthorized Access to Private Activity Logs"
date: 2026-11-22
categories: [Bug Bounty, Web, API Security, Access Control]
tags: [broken-access-control, idor, bola, api-security, privacy, authorization, information-disclosure]
image:
  path: assets/Accessing_Private_Board_Activity_Logs_Without_Authorization/1.png
---

# Unauthorized Access to Private Activity Logs

## Introduction

During a security assessment, I identified a Broken Access Control vulnerability that allowed an authenticated user with a limited role to retrieve activity records belonging to a private resource they were not authorized to access.

According to the platform's official documentation, Private Boards are accessible only to members who have been explicitly authorized to access them.

Users who are not members of a Private Board should not be able to view its contents or access information associated with it.

This establishes the expected access control behavior: access to a Private Board and its associated data must be restricted to authorized members.

![Private Board access restriction](/assets/Accessing_Private_Board_Activity_Logs_Without_Authorization/0.png)

Although the application correctly restricted access through its user interface, the backend operations responsible for retrieving activity records did not appear to enforce the same authorization restrictions.

By modifying the authenticated session while keeping the requested resource unchanged, I was able to retrieve historical activity data and associated metadata.


## Understanding the Access Control Model

The application supported private resources that were intended to be accessible only to explicitly authorized members.

To validate this restriction, I used two accounts with different permission levels:

- **Account A:** An administrator with access to the private resource.
- **Account B:** An authenticated viewer without membership or access permissions.

When Account B attempted to access the private resource through the application interface, access was denied.

However, this restriction was not consistently enforced by the backend.

![Unauthorized activity log response](/assets/Accessing_Private_Board_Activity_Logs_Without_Authorization/1.png)

## Testing the Backend Authorization

I started by accessing the private resource using the authorized administrator account and inspecting the network traffic generated when opening its activity history.

I identified two backend operations:

1. An operation responsible for retrieving historical activity records.
2. Another operation responsible for retrieving the number of new activity events.

I then repeated the same requests using the authenticated session of Account B.

The requested resource remained unchanged. Only the authenticated session was different.

Both operations returned successful responses, even though Account B was not authorized to access the private resource.

This indicated that the backend was not properly validating resource membership before returning the requested information.

## Analyzing the Exposed Information

After reviewing the responses, I found that the activity records contained more information than simple event counts.

The exposed information included:

- Historical resource and item changes.
- Previous and updated values.
- User-related activity.
- User identifiers and email addresses.
- References to internal resource structures.
- Activity timestamps and aggregated metadata.
- Information about changes to users associated with the resource.

One particularly interesting case involved a user-related field update that exposed the associated user's email address and identifier.

Other activity records also revealed information about user assignments and subscription-related actions.

The second backend operation independently returned the number of new activity events, confirming that the authorization issue affected more than the historical records retrieval operation.

<!-- PHOTO 2: Insert sanitized screenshot showing the unauthorized backend response -->

## Impact

An authenticated user without access to a private resource could retrieve its historical activity information by sending requests through their own valid session.

The demonstrated impact included:

- **Personal Information Disclosure:** Exposure of user email addresses and identifiers.
- **Private Activity Disclosure:** Access to historical changes and operations.
- **Organizational Information Disclosure:** Exposure of relationships between users and private resources.
- **Metadata Exposure:** Access to internal identifiers, activity counts, and structural information.

This could allow unauthorized users to monitor activity associated with resources they were never intended to access.

## Vulnerability Classification

| Field | Value |
|---|---|
| Vulnerability | Broken Access Control |
| CWE | CWE-862 — Missing Authorization |
| Suggested Severity | Medium |
| CVSS 3.1 | 6.5 (Provisional) |
| Attack Vector | Network |
| Privileges Required | Low |
| User Interaction | None |
| Primary Impact | Confidentiality |

## Root Cause

The issue was caused by inconsistent authorization enforcement between the frontend and backend.

The user interface correctly restricted access to private resources, but the backend operations responsible for retrieving activity records and event counts did not consistently validate whether the authenticated user was authorized to access the requested resource.

This allowed a user to bypass the intended restrictions by directly invoking backend functionality.

## Remediation

To prevent this issue, authorization should be enforced on the server side for every operation that accesses private resource information.

Recommended actions:

1. Validate the authenticated user's permissions before returning activity records.
2. Apply the same authorization checks to activity counts and aggregated metadata.
3. Ensure that private resource membership restrictions apply to historical activity data.
4. Protect user-related events and personal information with the same authorization policy.
5. Centralize authorization logic to avoid inconsistent checks across backend operations.

## Conclusion

This finding demonstrates why frontend restrictions should never be treated as the primary security boundary.

Even when the interface correctly prevents unauthorized users from opening a private resource, backend operations must independently verify access permissions before returning sensitive information.

Testing the same functionality with different user roles and comparing the resulting backend responses can reveal authorization gaps that are not visible through normal application usage.
