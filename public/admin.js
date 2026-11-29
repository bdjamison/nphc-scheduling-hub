const $ = id => document.getElementById(id);

const EVENTS = {
  'vsu-holiday-2026': {
    label: 'VSU Holiday Potluck',
    organization: 'VSU Alumni Association • Howard County',
    date: 'December 13',
    primary: '#173C86',
    secondary: '#F47920'
  },
  'kpl-holiday-2026': {
    label: 'KPL Holiday Dinner',
    organization: 'Alpha Phi Alpha Fraternity, Inc. • Kappa Phi Lambda Chapter',
    date: 'December 19',
    primary: '#111111',
    secondary: '#C5A253'
  }
};

const params = new URLSearchParams(location.search);
let eventId = EVENTS[params.get('eventId')]
  ? params.get('eventId')
  : 'vsu-holiday-2026';

let data = null;
let filter = 'pending';

const el = (tag, cls, txt) => {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (txt !== undefined) x.textContent = String(txt);
  return x;
};

function eventUrl(path) {
  return `${path}?eventId=${encodeURIComponent(eventId)}`;
}

function updateHeading() {
  const event = EVENTS[eventId];
  document.title = `${event.label} — Administration`;

  document.querySelector('header .eyebrow').textContent =
    event.organization + ' • ADMINISTRATION';

  document.querySelector('header h1').textContent =
    event.label + ' — Dashboard';

  document.querySelector('header').style.backgroundColor =
    event.primary;

  document.querySelector('header').style.borderBottom =
    `6px solid ${event.secondary}`;

  document.querySelector('main a[href="/"]').href =
    eventUrl('/');

  document.querySelector('footer').textContent =
    event.organization;
}

function selectEvent() {
  const main = document.querySelector('main');
  const holder = el('div', 'card');
  holder.style.marginBottom = '16px';

  const label = el('label', '', 'Manage event');
  label.htmlFor = 'eventSelect';

  const select = document.createElement('select');
  select.id = 'eventSelect';

  for (const [id, item] of Object.entries(EVENTS)) {
    select.add(new Option(item.label, id));
  }

  select.value = eventId;

  select.onchange = () => {
    eventId = select.value;

    history.replaceState(null, '', eventUrl('/admin.html'));
    filter = 'pending';

    document.querySelectorAll('[data-filter]').forEach(b => {
      b.className =
        b.dataset.filter === 'pending'
          ? 'active'
          : 'secondary';
    });

    updateHeading();
    refresh();
  };

  holder.append(label, select);
  main.insertBefore(holder, main.children[1]);
  updateHeading();
}

async function refresh() {
  try {
    const r = await fetch(eventUrl('/api/potluck'), {
      cache: 'no-store'
    });

    if (!r.ok) throw Error('Unable to load');

    data = await r.json();

    if (!Array.isArray(data.submissions)) {
      throw Error(
        'You do not have administrator access to this event.'
      );
    }

    render();
  } catch (e) {
    data = null;
    $('records').textContent = e.message;
    $('counts').replaceChildren();
    $('attendanceOverview').replaceChildren();
    $('attendeeRows').replaceChildren();
    $('foodOverview').replaceChildren();
    $('foodRows').replaceChildren();
  }
}

function render() {
  const rows = data.submissions;
  renderOverview(rows);

  const counts = $('counts');
  counts.replaceChildren();

  for (const status of [
    'pending', 'approved', 'declined', 'revoked'
  ]) {
    const box = el('div', 'count');

    box.append(
      el('b', '', rows.filter(r => r.status === status).length),
      el('span', '',
        status[0].toUpperCase() + status.slice(1))
    );

    counts.append(box);
  }

  const search = $('search').value.toLowerCase();
  const records = $('records');
  records.replaceChildren();

  const filtered = rows.filter(r =>
    (filter === 'all' || r.status === filter) &&
    [r.name, r.dish, r.category]
      .join(' ')
      .toLowerCase()
      .includes(search)
  );

  if (!filtered.length) {
    records.append(
      el('p', 'hint', 'No matching submissions.')
    );
  }

  for (const r of filtered) {
    const box = el('div', 'item');
    const head = el('div', 'cat-title');

    head.append(
      el('strong', '', r.name),
      el('span', 'status ' + r.status, r.status)
    );

    box.append(
      head,
      el('p', '',
        `${r.dish} • ${r.servings} servings • ${r.category}`),
      el('p', 'hint',
        `RSVP: ${r.attendees ?? 1} attendee(s) • ` +
        `Submitted: ${new Date(r.createdAt).toLocaleString()}`),
      el('p', 'hint',
        `Email: ${r.email || 'Not provided'} • ` +
        `Mobile: ${r.phone || 'Not provided'}` +
        (r.notes ? ` • Notes: ${r.notes}` : ''))
    );

    if (r.approvedBy) {
      box.append(
        el('p', 'hint',
          `Approved by ${r.approvedBy} on ` +
          new Date(r.approvedAt).toLocaleString())
      );
    }

    if (r.status === 'pending') {
      const event = EVENTS[eventId];

      const sms =
        `Hi ${r.name}, this is the organizer for the ` +
        `${event.label}. We're confirming your ` +
        `${event.date} signup for ${r.dish} ` +
        `(${r.servings} servings). ` +
        `Please reply to confirm your signup. Thank you!`;

      const link = el('a', 'button secondary', 'Open SMS');
      link.href =
        `sms:${String(r.phone || '').replace(/[^+\d]/g, '')}` +
        `?body=${encodeURIComponent(sms)}`;

      const copy = el('button', 'secondary', 'Copy text');

      copy.onclick = () =>
        navigator.clipboard.writeText(sms)
          .then(() => {
            $('adminMessage').textContent = 'Text copied.';
          })
          .catch(() => {
            $('adminMessage').textContent =
              'Unable to copy text.';
          });

      const label = el('label');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.style.width = 'auto';

      label.append(
        cb,
        document.createTextNode(
          ' I received a text reply confirming this signup'
        )
      );

      const approve = el('button', 'success', 'Approve');
      approve.disabled = true;

      cb.onchange = () => {
        approve.disabled = !cb.checked;
      };

      approve.onclick = () =>
        decide(r, 'approve', true);

      const decline = el('button', 'danger', 'Decline');
      decline.onclick = () => decide(r, 'decline');

      const actions = el('div', 'actions');
      actions.append(link, copy, approve, decline);
      box.append(label, actions);

    } else if (r.status === 'approved') {
      const revoke = el(
        'button', 'danger', 'Revoke approval'
      );

      revoke.onclick = () => decide(r, 'revoke');
      box.append(revoke);

    } else {
      const reopen = el(
        'button', 'secondary', 'Reopen for verification'
      );

      reopen.onclick = () => decide(r, 'reopen');
      box.append(reopen);
    }

    records.append(box);
  }

}

async function decide(row, action, textConfirmed = false) {
  if (action === 'approve' && !textConfirmed) return;

  let note = '';

  if (action === 'decline' || action === 'revoke') {
    note = prompt(
      `Reason to ${action} ${row.name}:`
    ) || '';

    if (!note.trim()) return;
  }

  if (!confirm(
    `${action.toUpperCase()} ${row.name}'s signup?`
  )) return;

  try {
    const r = await fetch(
      eventUrl(
        `/api/potluck/${encodeURIComponent(row.id)}/decision`
      ),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action,
          textConfirmed,
          note
        })
      }
    );

    const d = await r.json();

    if (!r.ok) {
      throw Error(d.error || 'Unable to update');
    }

    $('adminMessage').className = 'ok';
    $('adminMessage').textContent =
      `Signup ${d.status}.`;

    await refresh();

  } catch (e) {
    $('adminMessage').className = 'error';
    $('adminMessage').textContent = e.message;
  }
}

function renderOverview(rows) {
  const roster = data.roster || [];

  const approved = roster.filter(
    r => r.status === 'approved'
  );

  const pending = roster.filter(
    r => r.status === 'pending'
  );

  const total = arr =>
    arr.reduce(
      (sum, r) => sum + (Number(r.attendees) || 1), 0
    );

  const guests = arr =>
    arr.reduce(
      (sum, r) =>
        sum + Math.max(0, (Number(r.attendees) || 1) - 1),
      0
    );

  const servings = arr =>
    arr.reduce(
      (sum, r) => sum + (Number(r.servings) || 0),
      0
    );

  const summary = $('attendanceOverview');
  summary.replaceChildren();

  const tiles = el('div', 'board-summary');

  for (const [label, value] of [
    ['Confirmed people', total(approved)],
    ['Approved RSVPs', approved.length],
    ['Additional guests', guests(approved)],
    ['Pending people', total(pending)],
    ['Approved food servings',
      servings(rows.filter(r => r.status === 'approved'))],
    ['Pending food servings',
      servings(rows.filter(r => r.status === 'pending'))]
  ]) {
    const tile = el('div', 'board-tile');

    tile.append(
      el('b', '', value),
      el('span', '', label)
    );

    tiles.append(tile);
  }

  summary.append(tiles);

  const attendeeBody = $('attendeeRows');
  attendeeBody.replaceChildren();

  const active = [...roster].sort(
    (a, b) => a.name.localeCompare(b.name)
  );

  if (!active.length) {
    const tr = el('tr');
    const td = el('td', '', 'No registrations yet.');
    td.colSpan = 5;
    tr.append(td);
    attendeeBody.append(tr);
  }

  for (const r of active) {
    const tr = el('tr');
    const n = Number(r.attendees) || 1;

    const values = [
      r.name,
      Math.max(0, n - 1),
      n,
      r.contributions
        .map(c => `${c.dish} (${c.servings})`)
        .join('; '),
      r.status
    ];

    for (const value of values) {
      tr.append(el('td', '', value));
    }

    attendeeBody.append(tr);
  }

  const food = $('foodOverview');
  food.replaceChildren();

  for (const c of data.categories || []) {
    if (eventId === 'kpl-holiday-2026') {
      if (['drink','dessert'].includes(c.id)) continue;
      const card = el('div','food-category');
      card.append(el('strong','',`${c.icon || ''} ${c.name}`),el('p','',`${c.approved} approved contributor(s) • ${c.pending} pending`),el('p','hint',`${c.approvedServings || 0} approved portions • ${c.pendingServings || 0} pending portions`));
      food.append(card);
      continue;
    }
    const a = Number(c.approved) || 0;
    const p = Number(c.pending) || 0;
    const t = Number(c.target) || 0;

    const card = el('div', 'food-category');

    card.append(
      el('strong', '', `${c.icon || ''} ${c.name}`),
      el('p', '',
        `${a} approved contributor(s) / ` +
        `${t} minimum • ${p} pending`),
      el('p', 'hint',
        `${c.approvedServings || 0} approved portions • ` +
        `${c.pendingServings || 0} pending portions`)
    );

    const track = el('div', 'board-track');
    const fill = el('div', 'board-fill');

    fill.style.width =
      `${t ? Math.min(100, a / t * 100) : 0}%`;

    track.append(fill);
    card.append(track);

    const message =
      a > t
        ? `${a - t} additional contributor(s) — more welcome`
        : a === t
          ? 'Contributor goal met — more welcome'
          : `${t - a} more contributor(s) suggested`;

    card.append(el('small', '', message));
    food.append(card);
  }

  const foodBody = $('foodRows');
  foodBody.replaceChildren();

  const activeContributions = rows.filter(
    r => ['approved', 'pending'].includes(r.status)
  );

  if (!activeContributions.length) {
    const tr = el('tr');
    const td = el('td', '', 'No food commitments yet.');
    td.colSpan = 5;
    tr.append(td);
    foodBody.append(tr);
  }

  for (const r of activeContributions) {
    const tr = el('tr');

    const category = (data.categories || []).find(
      c => c.id === r.category
    );

    for (const value of [
      r.name,
      category?.name || r.category,
      r.dish,
      r.servings,
      r.status
    ]) {
      tr.append(el('td', '', value));
    }

    foodBody.append(tr);
  }
}

document.querySelectorAll('[data-filter]').forEach(b => {
  b.onclick = () => {
    filter = b.dataset.filter;

    document.querySelectorAll('[data-filter]').forEach(x => {
      x.className =
        x === b ? 'active' : 'secondary';
    });

    if (data) render();
  };
});

$('search').addEventListener(
  'input',
  () => data && render()
);

selectEvent();
refresh();