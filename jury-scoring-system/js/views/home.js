// Home view: lists events the current user has access to and routes them in.
// Admin sees "Create event" + all events. Other roles see just their assigned events.

(function () {
  async function render(ctx, mount) {
    const isAdmin = Auth.isAdmin();
    const events = await Auth.listMyEvents();

    mount.innerHTML = `
      <div class="page page-home">
        <header class="page-header">
          <div>
            <h1>Your events</h1>
            <p class="page-sub">${
              isAdmin
                ? 'You are signed in as <strong>admin</strong>. You can create and manage all events.'
                : 'Events you are assigned to as OC, judge, or applicant.'
            }</p>
          </div>
          <div class="page-actions">
            ${isAdmin ? `<a href="#/admin/events/new" class="btn btn-primary">+ New event</a>` : ''}
          </div>
        </header>

        <section class="event-grid">
          ${
            events.length === 0
              ? `<div class="empty-view">
                   <h3>No events yet</h3>
                   <p>${
                     isAdmin
                       ? 'Click "+ New event" to create your first one.'
                       : 'You have not been invited to any events yet. An organizer will need to add you.'
                   }</p>
                 </div>`
              : events
                  .map((ev) => eventCard(ev, isAdmin))
                  .join('')
          }
        </section>
      </div>
    `;

    // Card click handlers.
    mount.querySelectorAll('[data-event-link]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-event-link');
        Router.navigate(`/event/${id}`);
      });
    });
  }

  function eventCard(ev, isAdmin) {
    const phase = ev.phase || 'setup';
    const role = ev._myRole || 'admin';
    const phaseLabel = {
      setup: 'Setup',
      registration: 'Registration open',
      scoring: 'Scoring in progress',
      results: 'Results published',
      closed: 'Closed',
    }[phase];

    return `
      <div class="event-card" data-event-link="${Shared.escape(ev.id)}" tabindex="0" role="button">
        <div class="event-card-header">
          <h3>${Shared.escape(ev.name || 'Untitled event')}</h3>
          <span class="badge badge-role badge-${role}">${role.toUpperCase()}</span>
        </div>
        <p class="event-card-desc">${Shared.escape(ev.description || '')}</p>
        <div class="event-card-meta">
          <span class="phase-pill phase-${phase}">${phaseLabel}</span>
          ${ev.startDate ? `<span class="event-date">${Shared.escape(ev.startDate)}</span>` : ''}
        </div>
      </div>
    `;
  }

  window.Views = window.Views || {};
  window.Views.home = render;
})();
