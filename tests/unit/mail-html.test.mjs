// Received mail shown in the webmail (É9): sanitised HTML, remote images
// blocked until allowed, address fields and reply subjects.
import { loadTs, check, done } from "./load-ts.mjs";

const m = await loadTs("src/modules/mail/ui/mail-html.ts", ["isomorphic-dompurify"]);

const evil = `<p onclick="x()">Bonjour</p><script>alert(1)</script><style>body{background:url(https://t.x/a)}</style>
<img src="https://track.example/p.gif"><img src="cid:logo"><a href="javascript:alert(1)">a</a><a href="https://ok.dz">b</a>
<form action="https://x"><input name=p></form><iframe src="https://x"></iframe><div style="background:url(https://t.x/b)">c</div>
<svg onload="alert(1)"></svg>`;
const blocked = m.sanitizeMailHtml(evil, { remoteImages: false });
check(
  "html: scripts, styles, forms, frames, svg and handlers removed",
  !/<script|<style|<form|<input|<iframe|<svg|onclick|onload/i.test(blocked.html),
);
check(
  "html: javascript: links removed, others open in a new tab without referrer",
  !blocked.html.includes("javascript:") &&
    /<a href="https:\/\/ok\.dz" target="_blank" rel="noopener noreferrer">/.test(blocked.html),
);
check(
  "html: remote images blocked and counted, inline (cid:) kept",
  blocked.blockedImages === 1 &&
    !blocked.html.includes("track.example") &&
    blocked.html.includes('src="cid:logo"'),
);
check("html: CSS url() removed", !blocked.html.includes("t.x/b"));
const shown = m.sanitizeMailHtml(evil, { remoteImages: true });
check(
  "html: remote images shown once allowed",
  shown.blockedImages === 0 && shown.html.includes("track.example"),
);

const a = m.splitAddresses(
  "Karim@MediLink.local; labo@medilink.local, karim@medilink.local <x@y.dz> pas-une-adresse",
);
check(
  "addresses: split, lower-cased, de-duplicated, brackets removed",
  a.valid.join() === "karim@medilink.local,labo@medilink.local,x@y.dz" &&
    a.invalid.join() === "pas-une-adresse",
);
check(
  "subject: one prefix, whatever the language of the original",
  m.replySubject("RE: Tr : Fwd: Bilan", "Re :") === "Re : Bilan" &&
    m.replySubject("رد: نتائج", "Re:") === "Re: نتائج",
);
check("quote: every line quoted", m.quoteText("a\nb\n") === "> a\n> b");

done();
