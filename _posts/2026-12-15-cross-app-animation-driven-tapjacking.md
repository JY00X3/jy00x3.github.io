---
title: "Animation-Driven Tapjacking on Android: How a Custom Activity Transition Can Hijack User Intent"
date: 2026-12-15
categories: [Bug Bounty, Mobile, Android Security]
tags: [tapjacking, ui-redressing, android, animation-abuse, activity-transition, permission-bypass, mobile-security]
image:
  path: /assets/tapjacking/cover.png
---

## Overview

I reproduced a public animation-driven tapjacking proof of concept in a controlled Android emulator lab, then extended it into a two-app lab PoC to validate the same primitive across app boundaries. The issue is a UI trust failure: a malicious app launches a sensitive target activity with a custom animation that makes the target nearly invisible while it still accepts touch input. The user thinks they are tapping the attacker's UI, but the tap is delivered to the hidden sensitive UI.

This differs from classic overlay tapjacking. Instead of drawing over another app, the attacker abuses a legitimate activity transition animation.

## Attack Requirements

- **A normal installed attacker app.** No special Android permission is needed for the animation itself.
- **A launchable sensitive target UI.** In the original PoC this is the system camera-permission request; in the cross-app variant it is another app's exported/launchable sensitive activity.
- **Custom transition animation control.** The attacker calls `ActivityOptions.makeCustomAnimation(...)` when starting the target activity.
- **Lure-to-target alignment.** The attacker places a lure button at the screen position where the target's sensitive control (e.g., Allow/Confirm) will appear.
- **User tap during the animation window.** The original PoC uses a ~6 second attack window (5.5 s countdown) and retries if the action does not complete.
- **Device/layout tuning.** Positioning depends on device/OS version and screen layout. The animation offsets/scale may need adjustment; increasing alpha is useful for debugging alignment.

## How the Attack Happens

### 1. Lure

The attacker app shows a benign screen with a **Start** button. After Start, it shows a lure such as **Click here** positioned over the expected location of the target's sensitive button.

![Attacker app start screen](/assets/tapjacking/start_attacker_app.png)

![Attacker app showing the Click here lure](/assets/tapjacking/clickhere.png)

### 2. Launch the sensitive target with a custom animation

The app builds an Intent to the sensitive target and attaches a custom animation bundle:

```java
// Illustrative / anonymized representation
Intent intent = new Intent("android.content.pm.action.REQUEST_PERMISSIONS");
intent.putExtra(
    "android.content.pm.extra.REQUEST_PERMISSIONS_NAMES",
    new String[] { "android.permission.CAMERA" }
);

ActivityOptions options = ActivityOptions.makeCustomAnimation(
    this,
    R.anim.fade_in,
    R.anim.fade_out
);

startActivityForResult(intent, REQUEST_CODE, options.toBundle());
```

Relevant PoC behavior:
- The permission request is launched as a normal activity request with a custom enter/exit animation.
- The attacker activity uses a launcher/single-instance task configuration and resets its own UI for retries.
- The app disables its own pending transition (`overridePendingTransition(0, 0)`) so the malicious custom animation is the visible transition.

### 3. Make the target invisible but interactive

The enter animation scales the incoming target massively and makes it nearly transparent:

```xml
<!-- Illustrative / anonymized representation -->
<set xmlns:android="http://schemas.android.com/apk/res/android"
    android:fillAfter="true"
    android:fillEnabled="true"
    android:repeatCount="1">

    <scale
        android:fromXScale="20.0" android:toXScale="20.0"
        android:fromYScale="20.0" android:toYScale="20.0"
        android:pivotX="50%" android:pivotY="50%"
        android:duration="2999" />

    <alpha
        android:fromAlpha="0.001" android:toAlpha="0.001"
        android:duration="2999" />
</set>
```

- **Near-zero alpha (0.001):** target UI is almost invisible.
- **20x scale:** enlarges the target so the sensitive control can be positioned over the lure.
- **~3 s duration, repeated, fill enabled:** keeps the deceptive state active during the tap window.
- **Exit animation:** `fade_out` is 0 ms.

For debugging/alignment, the animation can be tuned (position/scale offsets) and alpha can be increased to make the hidden target visible.

![Animation-driven tapjacking explanation](/assets/tapjacking/explain.png)

### 4. User tap lands on the hidden target

The user taps the visible lure. If alignment is right, the tap is delivered to the sensitive control on the hidden target activity. The original PoC runs a 5.5 second countdown; if the permission is not granted, it relaunches the attacker activity and retries.

### 5. Result

The original PoC considers the attack successful when the app displays **Permission granted**. The permission state can also be verified in system permission settings (permission manager).

![After clicking the lure during the attack window](/assets/tapjacking/afterclicking.png)

## Cross-App Variant (Last PoC)

I also built a controlled two-app PoC to test the same mechanism across app boundaries:

- **Victim app:** exported a harmless sensitive-action screen with a confirmation button (no sensitive permissions).
- **Attacker app:** launched the victim's sensitive activity by explicit intent/package with the same custom animation.

```java
// Illustrative / anonymized representation
Intent intent = new Intent("<VICTIM_SENSITIVE_ACTION>");
intent.setPackage("<VICTIM_PACKAGE>");

ActivityOptions options = ActivityOptions.makeCustomAnimation(
    this,
    R.anim.fade_in,
    R.anim.fade_out
);

startActivity(intent, options.toBundle());
```

The mechanism is identical: custom animation + lure alignment + tap during the transition window. Only the target changes (another app activity instead of a system permission prompt).

### Before user click

The victim app shows the sensitive confirmation screen and waits for user action.

![Victim app before user click](/assets/tapjacking/victim_app_before.png)

### After user click

When the tap lands on the hidden victim control during the animation window, the sensitive action is confirmed.

![Victim app after user click](/assets/tapjacking/victim_app_after.png)

## Lab Confirmation

**Confirmed:**
- Original permission PoC built/installed and ran in a controlled Android 15 emulator lab.
- Permission request launched with a custom animation (`t=CUSTOM` transition observed for the permission controller activity).
- A tap during the attack window granted camera permission to the PoC app and the app displayed the granted state.
- Cross-app PoC: attacker launched the victim's sensitive activity with the same custom animation (`t=CUSTOM`, `OPEN` transition), and the victim activity became the top resumed activity.

**Not confirmed:**
- No covert camera capture, background recording, or data exfiltration.
- No captured end-to-end artifact of the victim confirmation button being triggered in the cross-app run (alignment/timing dependent).
- Not validated across all devices/OS builds; positioning may require device-specific adjustment.

## Impact and Root Cause

**Impact (confirmed primitive):** a user can be tricked into approving a sensitive permission or, when alignment succeeds, interacting with a sensitive UI in another app. This breaks informed consent.

**Root cause:** attacker-controlled activity transition animations can render a sensitive target nearly invisible while it remains interactive. The platform accepts the resulting tap as valid user intent.

## Mitigations

- Ignore/constrain custom animations for sensitive system prompts and high-risk activities.
- Block touch input while a sensitive transition is not fully visible/stable.
- Enforce safe opacity/scale bounds for sensitive surfaces.
- Avoid exporting sensitive activities unnecessarily; require deliberate confirmation (press-and-hold/multi-step) for high-risk actions.
- Test UI security with transition-abuse cases (near-zero alpha, extreme scale, long duration).

## Conclusion

Animation-driven tapjacking turns an activity transition into a UI redressing primitive. The original PoC shows the minimal recipe: launch a sensitive target, apply a near-transparent oversized animation, lure a tap, and retry within a short window. My lab reproduction confirmed the permission-grant variant and the cross-app animated-launch primitive, showing the same risk applies beyond a single permission dialog.
