/* =====================================================================
   smooth.js — ตัวช่วย animation กลางของเว็บ Our Love Story
   ใส่ด้วย <script src="smooth.js" defer></script> (ต้องใช้คู่กับ smooth.css)
   ทำอะไรบ้าง:
     1) เฟดออกก่อนเปลี่ยนหน้า (ลิงก์ภายในเว็บ)
     2) สลับโหมดมืด/สว่างแบบ crossfade
     3) การ์ดไทม์ไลน์/แกลเลอรีค่อย ๆ โผล่ตอนเลื่อนถึง
     4) รูปภาพเฟดเข้าเมื่อโหลดเสร็จ
   ===================================================================== */
(function () {
    'use strict';

    var root = document.documentElement;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return; // ผู้ใช้ปิดแอนิเมชัน → ไม่ทำอะไรเลย

    /* ---------- 1) เฟดออกก่อนเปลี่ยนหน้า ---------- */
    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
        var url;
        try { url = new URL(a.href, location.href); } catch (err) { return; }
        if (url.protocol !== location.protocol || url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.search === location.search) return; // ลิงก์ #anchor ในหน้าเดิม
        e.preventDefault();
        root.classList.add('sm-leaving');
        setTimeout(function () { location.href = a.href; }, 180);
    });
    // กลับมาจาก bfcache (ปุ่ม Back) ต้องเอาสถานะเฟดออกคืน
    window.addEventListener('pageshow', function (e) {
        if (e.persisted) root.classList.remove('sm-leaving');
    });

    /* ---------- 2) สลับธีมแบบ crossfade ---------- */
    function wrapTheme() {
        var orig = window.toggleTheme;
        if (typeof orig !== 'function' || orig.__sm) return;
        var timer;
        function wrapped() {
            var self = this, args = arguments;
            if (document.startViewTransition) {
                root.classList.add('sm-theme-vt');
                var vt = document.startViewTransition(function () { orig.apply(self, args); });
                var clear = function () { root.classList.remove('sm-theme-vt'); };
                vt.finished.then(clear, clear);
                return;
            }
            root.classList.add('sm-theme-fade');
            orig.apply(self, args);
            clearTimeout(timer);
            timer = setTimeout(function () { root.classList.remove('sm-theme-fade'); }, 500);
        }
        wrapped.__sm = true;
        window.toggleTheme = wrapped;
    }
    wrapTheme();
    document.addEventListener('DOMContentLoaded', wrapTheme);

    /* ---------- 3) Reveal ตอนเลื่อนถึง ---------- */
    if (!('IntersectionObserver' in window)) return;

    // องค์ประกอบที่จะให้ค่อย ๆ โผล่ (เพิ่ม attribute data-reveal ที่ element ไหนก็ได้)
    var SEL = '#timeline-container > *, #grid-container > *, [data-reveal]';
    var onIndex = !!document.getElementById('timeline-container');
    if (onIndex) SEL += ', main > section';

    var gateOpen = false;
    var pending = [];

    var io = new IntersectionObserver(function (entries) {
        var n = 0;
        entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            io.unobserve(en.target);
            reveal(en.target, n++);
        });
    }, { threshold: 0.06, rootMargin: '0px 0px -6% 0px' });

    function reveal(el, n) {
        var delay = Math.min(n, 6) * 70;
        el.style.transitionDelay = delay + 'ms';
        el.classList.add('sm-in');
        setTimeout(function () {
            el.classList.remove('sm-reveal', 'sm-in');
            el.style.transitionDelay = '';
        }, 1100 + delay);
    }

    function watch(el) {
        if (gateOpen) io.observe(el); else pending.push(el);
    }

    // รอให้หน้า loading (Firebase) หายก่อน ไม่งั้นแอนิเมชันเล่นจบใต้ overlay
    function openGate() {
        if (gateOpen) return;
        gateOpen = true;
        pending.forEach(function (el) { io.observe(el); });
        pending = [];
    }
    (function waitLoader() {
        var l = document.getElementById('page-loader');
        function gone() {
            return !l || !document.contains(l) || l.classList.contains('loader-hidden') ||
                   getComputedStyle(l).display === 'none';
        }
        if (gone()) return openGate();
        var mo = new MutationObserver(function () {
            if (gone()) { mo.disconnect(); openGate(); }
        });
        mo.observe(l, { attributes: true, attributeFilter: ['class', 'style'] });
        setTimeout(function () { mo.disconnect(); openGate(); }, 8000); // กันพลาด
    })();

    function processReveal(nodes) {
        var groups = new Map();
        nodes.forEach(function (el) {
            if (el.__sm || !el.parentNode) return;
            if (el.querySelector && el.querySelector('#timeline-container, #grid-container')) return; // ตัวห่อรายการ
            if (getComputedStyle(el).display === 'contents') return;
            var list = groups.get(el.parentNode);
            if (!list) { list = []; groups.set(el.parentNode, list); }
            list.push(el);
        });
        groups.forEach(function (list, parent) {
            var firstBatch = !parent.__smInit;
            list.forEach(function (el) {
                el.__sm = true;
                // เรนเดอร์ซ้ำ (เช่น กดหัวใจ/ค้นหา): ใบที่เห็นอยู่แล้วไม่ต้องเล่นซ้ำ ให้เล่นเฉพาะที่อยู่ล่างจอ
                if (!firstBatch && el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
                el.classList.add('sm-reveal');
                watch(el);
            });
            parent.__smInit = true;
        });
    }

    /* ---------- 4) รูปเฟดเข้า ---------- */
    function fadeImg(img) {
        if (img.__smf || img.complete || img.hasAttribute('data-no-fade')) return;
        img.__smf = true;
        img.classList.add('sm-img-loading');
        function done() {
            img.removeEventListener('load', done);
            img.removeEventListener('error', done);
            img.classList.add('sm-img-fade');
            img.classList.remove('sm-img-loading');
            setTimeout(function () { img.classList.remove('sm-img-fade'); }, 700);
        }
        img.addEventListener('load', done);
        img.addEventListener('error', done);
    }

    /* ---------- เฝ้าดู DOM ที่ถูกเรนเดอร์ภายหลัง ---------- */
    function collect(node, revealOut) {
        if (node.nodeType !== 1) return;
        if (node.tagName === 'IMG') fadeImg(node);
        else if (node.querySelectorAll) {
            var imgs = node.querySelectorAll('img');
            for (var i = 0; i < imgs.length; i++) fadeImg(imgs[i]);
        }
        if (node.matches && node.matches(SEL)) revealOut.push(node);
        if (node.querySelectorAll) {
            var found = node.querySelectorAll(SEL);
            for (var j = 0; j < found.length; j++) revealOut.push(found[j]);
        }
    }

    function init() {
        var first = [];
        collect(document.body, first);
        processReveal(first);

        new MutationObserver(function (muts) {
            var toReveal = [];
            muts.forEach(function (m) {
                for (var i = 0; i < m.addedNodes.length; i++) collect(m.addedNodes[i], toReveal);
            });
            if (toReveal.length) processReveal(toReveal);
        }).observe(document.body, { childList: true, subtree: true });
    }

    if (document.body) init();
    else document.addEventListener('DOMContentLoaded', init);
})();
