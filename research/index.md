---
layout: default
title: Research
permalink: /research/
description: Browse offensive security research by category.
---
<section class="page-hero">
  <div class="wrap">
    <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span>{{ site.title }}</span></p>
    <h1 class="page-title">Research</h1>
    <p class="page-lead">Browse writeups and research notes by category.</p>
  </div>
</section>

<section class="page-content">
  <div class="wrap">
    <div class="areas-grid">
      <a class="area-card area-card-link" href="{{ '/research/bug-bounty/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/></svg></div>
        <h3 class="area-title">Bug Bounty</h3>
        <p class="area-desc">Real-world vulnerability research, bug bounty reports, and authorization testing.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Bug Bounty" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} post{% if c != 1 %}s{% endif %}</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/mobile-security/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 17h4"/></svg></div>
        <h3 class="area-title">Mobile Security</h3>
        <p class="area-desc">Android and iOS security research, reverse engineering, and mobile pentesting.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Mobile Security" or p.categories contains "Mobile" or p.categories contains "Android" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} post{% if c != 1 %}s{% endif %}</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/htb/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4" width="17" height="12" rx="2"/><path d="M8 20h8"/></svg></div>
        <h3 class="area-title">HTB</h3>
        <p class="area-desc">Hack The Box machines, labs, and penetration testing walkthroughs.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "HTB" or p.categories contains "HackTheBox" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} post{% if c != 1 %}s{% endif %}</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/ctf/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5v14M5 6h9l-1 3 4 1-1 3H5"/></svg></div>
        <h3 class="area-title">CTF</h3>
        <p class="area-desc">Capture-the-flag challenges, exploitation techniques, and technical writeups.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "CTF" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} post{% if c != 1 %}s{% endif %}</span>
      </a>
    </div>
  </div>
</section>
