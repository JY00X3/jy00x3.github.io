---
layout: default
title: Research
permalink: /research/
description: Browse offensive security research by focus area.
---
<section class="page-hero">
  <div class="wrap">
    <p class="eyebrow"><span class="eyebrow-line" aria-hidden="true"></span><span>{{ site.title }}</span></p>
    <h1 class="page-title">Research</h1>
    <p class="page-lead">Browse writeups and research notes by focus area.</p>
  </div>
</section>

<section class="page-content">
  <div class="wrap">
    <div class="areas-grid">
      <a class="area-card area-card-link" href="{{ '/research/bug-bounty/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/></svg></div>
        <h3 class="area-title">Bug Bounty</h3>
        <p class="area-desc">Real-world vulnerability research and disclosure writeups.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Bug Bounty" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/htb/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h16M4 12h16M4 17h10"/><path d="m17 15 2 2 3-4"/></svg></div>
        <h3 class="area-title">HTB</h3>
        <p class="area-desc">Hack The Box machines, Active Directory, and lab walkthroughs.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "HTB" or p.categories contains "HackTheBox" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/ctf/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 5v14M5 6h9l-1 3 4 1-1 3H5"/></svg></div>
        <h3 class="area-title">CTF</h3>
        <p class="area-desc">Capture The Flag challenges, exploitation, and writeups.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "CTF" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/mobile-security/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 17h4"/></svg></div>
        <h3 class="area-title">Mobile Security</h3>
        <p class="area-desc">Android and mobile application security research and reversing.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Mobile Security" or p.categories contains "Android" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/web-api-security/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 7 4 12l4 5M16 7l4 5-4 5M13 6l-2 12"/></svg></div>
        <h3 class="area-title">Web &amp; API Security</h3>
        <p class="area-desc">Web application, API, and access-control security research.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Web" or p.categories contains "API Security" or p.categories contains "Web Security" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
      <a class="area-card area-card-link" href="{{ '/research/security-research/' | relative_url }}">
        <div class="area-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3 20 7v5c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7l8-4Z"/><path d="m9 12 2 2 4-5"/></svg></div>
        <h3 class="area-title">Security Research</h3>
        <p class="area-desc">General security research, notes, and technical analysis.</p>
        <span class="area-count">{% assign c = 0 %}{% for p in site.posts %}{% if p.categories contains "Security" or p.categories contains "Security Research" %}{% assign c = c | plus: 1 %}{% endif %}{% endfor %}{{ c }} posts</span>
      </a>
    </div>
  </div>
</section>
