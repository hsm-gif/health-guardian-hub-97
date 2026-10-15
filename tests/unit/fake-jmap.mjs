// In-memory JMAP server (RFC 8620/8621 subset) for the mail gateway tests:
// session, Mailbox/Email/Thread/Identity/Quota/EmailSubmission methods,
// back-references, upload and download. Records every request.
export function fakeJmap({ user = "karim.haddad@medilink.local", quota = true } = {}) {
  const state = {
    requests: [],
    mailboxes: [
      { id: "mb-in", name: "Inbox", role: "inbox" },
      { id: "mb-sent", name: "Sent Items", role: "sent" },
      { id: "mb-drafts", name: "Drafts", role: "drafts" },
      { id: "mb-trash", name: "Deleted Items", role: "trash" },
      { id: "mb-junk", name: "Junk Mail", role: "junk" },
      { id: "mb-arch", name: "Archive", role: "archive" },
      { id: "mb-x", name: "Labo", role: null },
    ],
    emails: [],
    identities: [{ id: "id-1", email: user, name: "Karim Haddad", textSignature: "" }],
    blobs: new Map(),
    submissions: [],
    seq: 0,
  };
  const threadOf = (tid) => state.emails.filter((e) => e.threadId === tid);
  const add = (e) => {
    const email = {
      id: `e${++state.seq}`,
      threadId: e.threadId ?? `t${state.seq}`,
      keywords: {},
      receivedAt: new Date(Date.UTC(2026, 9, 1, 8, state.seq)).toISOString(),
      messageId: [`<m${state.seq}@x>`],
      references: null,
      preview: (e.text ?? "").slice(0, 40),
      hasAttachment: false,
      attachments: [],
      ...e,
    };
    state.emails.push(email);
    return email;
  };
  state.add = add;

  const matches = (e, f) => {
    if (!f) return true;
    if (f.operator === "AND") return f.conditions.every((c) => matches(e, c));
    if (f.inMailbox && !e.mailboxIds[f.inMailbox]) return false;
    if (f.text && !`${e.subject} ${e.text ?? ""}`.toLowerCase().includes(f.text.toLowerCase()))
      return false;
    if (f.from && !(e.from ?? []).some((a) => a.email.includes(f.from))) return false;
    if (f.hasAttachment && !e.hasAttachment) return false;
    if (f.notKeyword && e.keywords[f.notKeyword]) return false;
    if (f.hasKeyword && !e.keywords[f.hasKeyword]) return false;
    if (f.before && !(e.receivedAt < f.before)) return false;
    if (f.after && !(e.receivedAt >= f.after)) return false;
    return true;
  };

  const getPath = (obj, path) => {
    const parts = path.split("/").filter(Boolean);
    let cur = [obj];
    for (const p of parts) cur = p === "*" ? cur.flat() : cur.map((c) => c?.[p]);
    return cur.flat();
  };

  const view = (e, props) => {
    const full = {
      ...e,
      mailboxIds: { ...e.mailboxIds },
      htmlBody: e.html
        ? [{ partId: "h", type: "text/html" }]
        : [{ partId: "b", type: "text/plain" }],
      textBody: [{ partId: "b", type: "text/plain" }],
      bodyValues: { b: { value: e.text ?? "" }, ...(e.html ? { h: { value: e.html } } : {}) },
    };
    return props ? Object.fromEntries(props.map((p) => [p, full[p]])) : full;
  };

  const applyPatch = (e, patch) => {
    for (const [k, v] of Object.entries(patch)) {
      if (k === "mailboxIds") e.mailboxIds = { ...v };
      else if (k.startsWith("mailboxIds/")) {
        const id = k.slice(11);
        if (v) e.mailboxIds[id] = true;
        else delete e.mailboxIds[id];
      } else if (k.startsWith("keywords/")) {
        const kw = k.slice(9);
        if (v) e.keywords[kw] = true;
        else delete e.keywords[kw];
      }
    }
  };

  const methods = {
    "Mailbox/get": () => ({
      list: state.mailboxes.map((m) => {
        const inBox = state.emails.filter((e) => e.mailboxIds[m.id]);
        return {
          ...m,
          totalEmails: inBox.length,
          unreadEmails: inBox.filter((e) => !e.keywords.$seen).length,
        };
      }),
    }),
    "Email/query": (a) => {
      let list = state.emails.filter((e) => matches(e, a.filter));
      list.sort((x, y) => (x.receivedAt < y.receivedAt ? 1 : -1));
      if (a.collapseThreads) {
        const seen = new Set();
        list = list.filter((e) => (seen.has(e.threadId) ? false : seen.add(e.threadId)));
      }
      const ids = list.slice(a.position ?? 0, (a.position ?? 0) + (a.limit ?? 50)).map((e) => e.id);
      return { ids, total: list.length, position: a.position ?? 0 };
    },
    "Email/get": (a) => ({
      list: a.ids
        .map((id) => state.emails.find((e) => e.id === id))
        .filter(Boolean)
        .map((e) => view(e, a.properties)),
      notFound: a.ids.filter((id) => !state.emails.some((e) => e.id === id)),
    }),
    "Thread/get": (a) => ({
      list: [...new Set(a.ids)]
        .filter((t) => threadOf(t).length)
        .map((t) => ({ id: t, emailIds: threadOf(t).map((e) => e.id) })),
    }),
    "Email/set": (a, created) => {
      const out = {
        created: {},
        notCreated: {},
        updated: {},
        notUpdated: {},
        destroyed: [],
        notDestroyed: {},
      };
      for (const [cid, e] of Object.entries(a.create ?? {})) {
        const email = add({
          ...e,
          text: e.bodyValues?.body?.value,
          keywords: { ...(e.keywords ?? {}) },
          mailboxIds: { ...e.mailboxIds },
          hasAttachment: (e.attachments ?? []).length > 0,
        });
        out.created[cid] = { id: email.id };
        created[`#${cid}`] = email.id;
      }
      for (const [id, patch] of Object.entries(a.update ?? {})) {
        const e = state.emails.find((x) => x.id === id);
        if (!e) out.notUpdated[id] = { type: "notFound" };
        else (applyPatch(e, patch), (out.updated[id] = null));
      }
      for (const id of a.destroy ?? []) {
        const i = state.emails.findIndex((x) => x.id === id);
        if (i < 0) out.notDestroyed[id] = { type: "notFound" };
        else (state.emails.splice(i, 1), out.destroyed.push(id));
      }
      return out;
    },
    "EmailSubmission/set": (a, created) => {
      const out = { created: {}, notCreated: {} };
      for (const [cid, s] of Object.entries(a.create ?? {})) {
        const emailId = created[s.emailId] ?? s.emailId;
        const e = state.emails.find((x) => x.id === emailId);
        if (!e || ![...(e.to ?? []), ...(e.cc ?? []), ...(e.bcc ?? [])].length) {
          out.notCreated[cid] = { type: "noRecipients" };
          continue;
        }
        state.submissions.push({ identityId: s.identityId, emailId });
        out.created[cid] = { id: `sub${state.submissions.length}` };
        const patch = a.onSuccessUpdateEmail?.[`#${cid}`];
        if (patch) applyPatch(e, patch);
      }
      return out;
    },
    "Identity/get": () => ({ list: state.identities.map((i) => ({ ...i })) }),
    "Identity/set": (a) => {
      for (const [id, patch] of Object.entries(a.update ?? {}))
        Object.assign(
          state.identities.find((i) => i.id === id),
          patch,
        );
      return { updated: Object.fromEntries(Object.keys(a.update ?? {}).map((k) => [k, null])) };
    },
    "Quota/get": () => ({ list: [{ id: "q", used: 1234, hardLimit: 5000 }] }),
  };

  const fetchImpl = async (url, init = {}) => {
    state.requests.push({
      url,
      method: init.method ?? "GET",
      headers: init.headers,
      body: init.body,
    });
    const u = new URL(url);
    if (u.pathname === "/.well-known/jmap")
      return Response.json({
        apiUrl: "https://mail.example/jmap/",
        downloadUrl: "https://mail.example/jmap/download/{accountId}/{blobId}/{name}?accept={type}",
        uploadUrl: "https://mail.example/jmap/upload/{accountId}/",
        primaryAccounts: { "urn:ietf:params:jmap:mail": "acc1" },
        capabilities: {
          "urn:ietf:params:jmap:core": {},
          ...(quota ? { "urn:ietf:params:jmap:quota": {} } : {}),
        },
      });
    if (u.pathname.startsWith("/jmap/upload/")) {
      const blobId = `blob${state.blobs.size + 1}`;
      const data = init.body;
      state.blobs.set(blobId, data);
      return Response.json({
        accountId: "acc1",
        blobId,
        type: init.headers["Content-Type"],
        size: data.byteLength ?? data.length,
      });
    }
    if (u.pathname.startsWith("/jmap/download/")) {
      const blobId = decodeURIComponent(u.pathname.split("/")[4]);
      return state.blobs.has(blobId)
        ? new Response(state.blobs.get(blobId))
        : new Response("", { status: 404 });
    }
    if (u.pathname === "/jmap/") {
      const req = JSON.parse(init.body);
      const responses = [];
      const created = {};
      for (const [name, args, callId] of req.methodCalls) {
        const resolved = { ...args };
        for (const [k, v] of Object.entries(args)) {
          if (k.startsWith("#")) {
            const src = responses.find((r) => r[2] === v.resultOf);
            resolved[k.slice(1)] = getPath(src[1], v.path);
            delete resolved[k];
          }
        }
        const fn = methods[name];
        responses.push(
          fn ? [name, fn(resolved, created), callId] : ["error", { type: "unknownMethod" }, callId],
        );
      }
      return Response.json({ methodResponses: responses });
    }
    return new Response("not found", { status: 404 });
  };
  return { state, fetch: fetchImpl };
}
