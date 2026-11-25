// Admin views: event creation + (Phase 2) full event management.
// For Phase 1, only the create-event flow is real. Event management is a stub.

(function () {
  async function renderNewEvent(ctx, mount) {
    mount.innerHTML = `
      <div class="page page-admin">
        <header class="page-header">
          <div>
            <h1>Create event</h1>
            <p class="page-sub">Set the basics. You can edit everything later in the event dashboard.</p>
          </div>
          <a href="#/" class="btn btn-secondary">Cancel</a>
        </header>

        <form id="newEventForm" class="form-card" novalidate>
          <label>Event name <span class="req">*</span>
            <input type="text" id="evName" required maxlength="100" placeholder="e.g. EcoMotion Hackathon 2026" />
          </label>
          <label>Short description
            <textarea id="evDesc" rows="3" maxlength="500" placeholder="One or two sentences shown on the event card."></textarea>
          </label>
          <div class="form-row">
            <label>Start date
              <input type="date" id="evStart" />
            </label>
            <label>End date
              <input type="date" id="evEnd" />
            </label>
          </div>
          <label>Scoring scale
            <select id="evScale">
              <option value="0-5">0 to 5 (half-point steps)</option>
              <option value="0-10" selected>0 to 10 (whole points)</option>
              <option value="0-100">0 to 100 (percentage)</option>
              <option value="custom">Custom — set per criterion later</option>
            </select>
          </label>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Create event</button>
          </div>
        </form>
      </div>
    `;

    Shared.$('#newEventForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = Shared.$('#evName').value.trim();
      if (!name) {
        Shared.toast('Event name required', 'error');
        return;
      }
      const desc = Shared.$('#evDesc').value.trim();
      const startDate = Shared.$('#evStart').value || null;
      const endDate = Shared.$('#evEnd').value || null;
      const scale = Shared.$('#evScale').value;

      const slug = Shared.slugify(name) || ('event-' + Date.now());
      const eventId = slug + '-' + Math.random().toString(36).slice(2, 6);

      const event = {
        name,
        slug: eventId,
        description: desc,
        startDate,
        endDate,
        scoringScale: scale,
        phase: 'setup',
        ownerUid: Auth.currentUser.uid,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        settings: {
          allowSelfRegistration: true,
          showLiveResults: false,
          requireAllCriteria: true,
        },
      };

      try {
        await FB.set(`events/${eventId}`, event);
        // Owner is implicit admin globally; no per-event role write needed unless they want OC-level perms.
        await Audit.log(eventId, 'event.create', { eventId }, { after: event });
        Shared.toast('Event created', 'success');
        Router.navigate(`/event/${eventId}`);
      } catch (err) {
        Shared.toast('Failed: ' + err.message, 'error');
      }
    });
  }

  async function renderEventDashboard(ctx, mount) {
    const eventId = ctx.params.id;
    const event = await FB.get(`events/${eventId}`);
    if (!event) {
      mount.innerHTML = `<div class="empty-view"><h2>Event not found</h2><a class="btn" href="#/">Back</a></div>`;
      return;
    }

    mount.innerHTML = `
      <div class="page page-event">
        <header class="page-header">
          <div>
            <h1>${Shared.escape(event.name)}</h1>
            <p class="page-sub">
              <span class="phase-pill phase-${event.phase}">${event.phase}</span>
              &nbsp;·&nbsp; ${Shared.escape(event.description || '')}
            </p>
          </div>
          <a href="#/" class="btn btn-secondary">← All events</a>
        </header>

        <div class="placeholder-grid">
          <div class="placeholder-card">
            <h3>Teams / Applicants</h3>
            <p>Coming in Phase 2 — manage teams, approve applicants, import CSV.</p>
          </div>
          <div class="placeholder-card">
            <h3>Judges & OC</h3>
            <p>Coming in Phase 2 — invite by email, set per-event roles & OC permissions.</p>
          </div>
          <div class="placeholder-card">
            <h3>Criteria & Awards</h3>
            <p>Coming in Phase 2 — define scoring criteria, weights, awards, rubric levels.</p>
          </div>
          <div class="placeholder-card">
            <h3>Live mode</h3>
            <p>Coming in Phase 5 — push current presenting team to all judges in real time.</p>
          </div>
          <div class="placeholder-card">
            <h3>Results & exports</h3>
            <p>Coming in Phase 6 — public results page, CSV/Excel/PDF exports.</p>
          </div>
          <div class="placeholder-card">
            <h3>Audit log</h3>
            <p>Coming in Phase 7 — every change tracked with who/when/what.</p>
          </div>
        </div>
      </div>
    `;
  }

  window.Views = window.Views || {};
  window.Views.adminNewEvent = renderNewEvent;
  window.Views.eventDashboard = renderEventDashboard;
})();
