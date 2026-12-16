---
title: "Research Article Title"
date: YYYY-MM-DD
categories:
  - Web Security
tags:
  - research
  - offensive-security
description: "Short description of the research and its impact."
# image:
#   path: /assets/img/example-cover.png
#   alt: "Cover image description"
---

## Introduction

Briefly explain the target context, what you were testing, and why the finding matters. Keep this factual.

## Vulnerability Overview

- **Vulnerability type:**
- **Affected component:**
- **Severity:**
- **Authentication required:**

## Technical Analysis

Describe the normal application behavior and the security assumption that was expected to hold.

### Normal Request

```http
GET /api/resource?id=123 HTTP/1.1
Host: target.example
Authorization: Bearer <token>
```

### Observed Behavior

Explain what the application did and why that behavior is interesting.

## Attack Scenario

Show how the issue can be abused in a realistic scenario.

```http
GET /api/resource?id=124 HTTP/1.1
Host: target.example
Authorization: Bearer <token>
```

> **Note:** Replace all sensitive values with safe placeholders before publishing.

## Proof of Concept

Document the minimal, reproducible steps.

1. Step one.
2. Step two.
3. Step three.

```bash
# Example command/output placeholder
curl -i "https://target.example/api/resource?id=124"
```

## Impact

Explain the real security impact. Be precise and evidence-based.

## Remediation

- Validate authorization on the server side.
- Enforce object-level access control.
- Add logging/monitoring for abuse patterns.

## References

- [Reference title](https://example.com)
