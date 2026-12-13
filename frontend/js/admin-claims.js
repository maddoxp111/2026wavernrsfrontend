// Claims use the signed-in staff session. Never forward the panel password.
var adminClaims = (() => {
  const el = id => document.getElementById('claim-' + id);
  const list = el('list'), filter = el('status'), search = el('search'), feedback = el('feedback');
  const labels = { open:'Open', approved:'Approved', rejected:'Denied' };
  const types = { rename:'Credit correction', transfer:'Transfer', remove:'Removal', stolen:'Ownership', misattributed:'Misattribution', other:'Other' };
  const changes = { set_creator_name:'Credit as', set_title:'Rename to', move_to_account:'Move to claimant’s account', move_to_archive:'Return to archive and credit as' };
  let generation = 0, active = false, saving = false;
  function valid(n) { return active && adminPw && n === generation; }
  function lock(value) {
    saving = value;
    filter.disabled = search.disabled = el('refresh').disabled = value;
    list.inert = value;
  }
  function searchRows() {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of list.children) {
      row.hidden = !row.searchText.includes(q);
      if (!row.hidden) shown++;
    }
    if (list.children.length) feedback.textContent = shown ? '' : 'No matching claims.';
  }
  function render(row) {
    const article = document.createElement('article');
    const name = '@' + (row.username || 'unknown');
    const type = types[row.claim_type] || 'Other';
    article.searchText = [name, type, row.listed_as, row.wanted_name, row.message, row.proof, row.comp_links, row.staff_note].join(' ').toLowerCase();
    const credit = [row.listed_as, row.wanted_name].filter(Boolean).join(' → ');
    const date = new Date(row.created_at).toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'});
    const open = row.status === 'open';
    article.innerHTML = `<div class="adm-line">
        <div class="claim-info"><strong>${escHtml(name)}</strong><span class="claim-kind">${escHtml(type)}</span>
          <div class="adm-meta">${escHtml([date, credit].filter(Boolean).join(' · '))}</div>
          <p>${escHtml(row.message || row.proof)}</p>
        </div>
        ${open ? '<div class="claim-actions"><button class="btn btn-sm claim-yes" data-decision="approve">AI Approve</button><button class="btn btn-sm btn-danger" data-decision="decline">AI Deny</button></div>' : ''}
      </div>
      <details class="claim-proof"><summary>Evidence and links</summary><p>${escHtml(row.proof || 'No proof provided.')}</p><p>${escHtml(row.comp_links)}</p></details>
      ${!open && row.staff_note ? '<p>Note to claimant · ' + escHtml(row.staff_note) + '</p>' : ''}
      <div class="claim-review" aria-live="polite"></div>`;
    if (!open) return article;
    const box = article.querySelector('.claim-review');
    const controls = article.querySelectorAll('[data-decision]');
    const path = '/claims/' + encodeURIComponent(row.id);
    const version = generation;
    let review;
    function busy(value) { controls.forEach(b => b.disabled = value); }
    async function preview(button) {
      if (!valid(version) || saving || button.disabled) return;
      const choice = button.dataset.decision;
      busy(true);
      box.textContent = 'Checking evidence…';
      try {
        if (!review) review = (await api(path + '/ai-review', {method:'POST',body:'{}'})).review;
        if (!valid(version)) return;
        if (!review?.review_id || !Array.isArray(review.actions)) throw Error('No current review. Refresh and try again.');
        const {decision,confidence,actions} = review;
        const approve = decision === 'approve';
        const held = !['high','medium'].includes(confidence) || review.warnings?.length ||
          !['approve','decline'].includes(decision) || (approve && !actions.length) ||
          actions.some(a => !Object.hasOwn(changes,a.type) || !a.album_id);
        const summary = held ? 'Needs staff review' : approve ? 'AI recommends approval' : 'AI recommends denial';
        const match = !held && decision === choice;
        box.innerHTML = `<strong>${summary}</strong> <span class="adm-meta">· ${escHtml(confidence)} confidence</span>
          <p>${escHtml(review.summary)}</p>`;
        if (!match) {
          const reason = held ? 'Review this case in the Archive panel.' : 'Choose ' + (approve ? 'AI Approve' : 'AI Deny') + ' to review that decision.';
          box.innerHTML += '<p class="adm-meta">Claim still open. ' + reason + '</p>';
          return;
        }
        const items = approve ? actions.map(action => {
          const comp = review.comps?.find(c => c.id === action.album_id);
          return '<li>' + escHtml(comp?.title || action.album_id) + ' · ' + escHtml(changes[action.type]) + ' ' + escHtml(action.value) + '</li>';
        }).join('') : '';
        box.innerHTML += (items ? '<ul>' + items + '</ul>' : '<p class="adm-meta">No changes to releases.</p>') +
          '<label>Note to claimant<textarea rows="2" maxlength="2000" class="wv-input"></textarea></label>' +
          '<div class="claim-actions"><button class="btn btn-sm btn-secondary">Cancel</button><button class="btn btn-sm ' +
          (approve ? 'btn-primary">Confirm approval' : 'btn-danger">Confirm denial') + '</button></div>';
        const note = box.querySelector('textarea');
        note.value = String(review.user_note || '').slice(0,2000);
        const [cancel,confirm] = box.querySelectorAll('button');
        cancel.onclick = () => {box.replaceChildren();button.focus();};
        confirm.onclick = async () => {
          if (saving || !valid(version) || !confirm.isConnected) return;
          lock(true);
          confirm.textContent = 'Saving…';
          try {
            const result = await api(path + '/ai-apply',{method:'POST',body:JSON.stringify({
              mode:'ai',expected_decision:choice,review_id:review.review_id,note:note.value.trim()
            })});
            if (!result.ok || result.decision !== choice) throw Error('Could not verify the decision. Refresh to check the claim.');
            if (valid(version)) showMsg('admin-alert', name + (approve ? ' approved.' : ' denied.'), 'success');
            if (active) load();
          } catch (e) {
            review = null;
            if (valid(version)) box.textContent = e.message || 'Could not save. Refresh to check the claim.';
          } finally { lock(false); }
        };
      } catch(e) {
        review = null;
        if (valid(version)) box.textContent = e.message || 'Could not review this claim.';
      } finally { busy(false); }
    }
    controls.forEach(button => button.onclick = () => preview(button));
    return article;
  }
  async function load() {
    const version = ++generation;
    list.replaceChildren();
    feedback.textContent = 'Loading claims…';
    try {
      const {claims, counts} = await api('/claims?status=' + filter.value);
      if (!valid(version)) return;
      for (const opt of filter.options) opt.textContent = labels[opt.value] + ' (' + Number(counts[opt.value] || 0) + ')';
      list.replaceChildren(...claims.map(render));
      feedback.textContent = claims.length ? '' : 'No ' + labels[filter.value].toLowerCase() + ' claims.';
      searchRows();
    } catch(e) {
      if (valid(version)) feedback.textContent = e.message || 'Could not load claims.';
    }
  }
  el('refresh').onclick = load;
  filter.onchange = () => {search.value = ''; clearMsg('admin-alert'); load();};
  search.oninput = searchRows;
  return {setActive(on) {
    active = on;
    if (on) load();
    else { generation++; list.replaceChildren(); }
  }};
})();
