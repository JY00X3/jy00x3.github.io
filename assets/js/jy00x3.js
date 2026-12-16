
/* jy00x3 blog interactions: nav, toc, code copy, callouts, image zoom */
(function () {
  'use strict';

  // Mobile nav
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // TOC build
  var prose = document.querySelector('[data-prose]');
  var tocList = document.querySelector('[data-toc-list]');
  var toc = document.getElementById('post-toc');
  if (prose && tocList && toc) {
    var headings = Array.prototype.slice.call(prose.querySelectorAll('h2, h3'));
    if (headings.length < 2) {
      toc.style.display = 'none';
    } else {
      var used = {};
      headings.forEach(function (h) {
        if (!h.id) {
          var id = (h.textContent || '').trim().toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '') || 'section';
          var base = id, n = 2;
          while (used[id] || document.getElementById(id)) { id = base + '-' + n; n++; }
          h.id = id;
        }
        used[h.id] = true;
        var li = document.createElement('li');
        if (h.tagName.toLowerCase() === 'h3') li.className = 'toc-h3';
        var a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = h.textContent;
        li.appendChild(a);
        tocList.appendChild(li);
      });

      // Active section highlight
      var links = Array.prototype.slice.call(tocList.querySelectorAll('a'));
      var setActive = function (id) {
        links.forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('href') === '#' + id); });
      };
      if ('IntersectionObserver' in window) {
        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) setActive(entry.target.id);
          });
        }, { rootMargin: '-90px 0px -65% 0px', threshold: 0 });
        headings.forEach(function (h) { observer.observe(h); });
      }

      // Mobile toc toggle
      var tocToggle = document.querySelector('[data-toc-toggle]');
      if (tocToggle) {
        tocToggle.addEventListener('click', function () {
          var open = toc.classList.toggle('is-open');
          tocToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
          var t = tocToggle.querySelector('.toc-toggle-text');
          if (t) t.textContent = open ? 'Hide' : 'Show';
        });
      }
    }
  }

  // Code copy buttons + language labels
  if (prose) {
    var pres = Array.prototype.slice.call(prose.querySelectorAll('pre'));
    pres.forEach(function (pre) {
      if (pre.closest('.code-block')) return;
      var wrapper = document.createElement('div');
      wrapper.className = 'code-block';
      var code = pre.querySelector('code');
      var lang = '';
      if (code) {
        var cls = (code.className || '');
        var m = cls.match(/language-([a-z0-9_+-]+)/i) || cls.match(/\b([a-z0-9_+-]+)\b/i);
        if (m && m[1] && m[1] !== 'highlighter' && m[1] !== 'rouge') lang = m[1];
      }
      // Rouge wraps as div.highlight > pre
      var highlight = pre.closest('.highlight');
      var node = (highlight && highlight.parentNode === prose) ? highlight : pre;
      node.parentNode.insertBefore(wrapper, node);
      wrapper.appendChild(node);
      if (lang) {
        wrapper.classList.add('has-lang');
        var label = document.createElement('span');
        label.className = 'code-lang';
        label.textContent = lang;
        wrapper.appendChild(label);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy';
      btn.textContent = 'Copy';
      btn.addEventListener('click', function () {
        var text = pre.innerText;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { done(btn); }, function () { fallback(text, btn); });
        } else { fallback(text, btn); }
      });
      wrapper.appendChild(btn);
    });

    function done(btn) {
      btn.textContent = 'Copied';
      btn.classList.add('is-copied');
      setTimeout(function () { btn.textContent = 'Copy'; btn.classList.remove('is-copied'); }, 1600);
    }
    function fallback(text, btn) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(btn); } catch (e) { btn.textContent = 'Error'; }
      document.body.removeChild(ta);
    }
  }

  // Callout blockquotes: **Warning:**, **Note:**, **Impact:**, **Remediation:**, **Info:**
  if (prose) {
    var map = {
      'warning': 'callout-warning',
      'danger': 'callout-danger',
      'critical': 'callout-danger',
      'impact': 'callout-impact',
      'remediation': 'callout-success',
      'fix': 'callout-success',
      'note': 'callout-info',
      'info': 'callout-info',
      'tip': 'callout-success'
    };
    prose.querySelectorAll('blockquote').forEach(function (bq) {
      var first = bq.querySelector('p:first-child, strong:first-child');
      if (!first) return;
      var text = (first.textContent || '').trim();
      var m = text.match(/^(Warning|Danger|Critical|Impact|Remediation|Fix|Note|Info|Tip)\s*:\s*/i);
      if (!m) return;
      var key = m[1].toLowerCase();
      bq.classList.add('callout', map[key] || 'callout-info');
      // Wrap the label
      if (first.tagName && first.tagName.toLowerCase() === 'p') {
        var html = first.innerHTML;
        var replaced = html.replace(/^(<strong>)?(Warning|Danger|Critical|Impact|Remediation|Fix|Note|Info|Tip)(<\/strong>)?\s*:\s*/i,
          '<span class="callout-title">$2</span>');
        if (replaced !== html) first.innerHTML = replaced;
      }
    });
  }

  // Simple image lightbox for post images
  if (prose) {
    var imgs = Array.prototype.slice.call(prose.querySelectorAll('img'));
    imgs.forEach(function (img) {
      img.style.cursor = 'zoom-in';
      img.addEventListener('click', function () { openLightbox(img); });
    });
  }
  function openLightbox(img) {
    var overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.innerHTML = '<button class="lightbox-close" aria-label="Close image">&times;</button><img class="lightbox-img" alt="">';
    var big = overlay.querySelector('img');
    big.src = img.currentSrc || img.src;
    big.alt = img.alt || '';
    function close() {
      overlay.classList.remove('is-open');
      setTimeout(function () { overlay.remove(); }, 180);
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    overlay.addEventListener('click', function (e) { if (e.target === overlay || e.target.classList.contains('lightbox-close')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { overlay.classList.add('is-open'); });
  }
})();
