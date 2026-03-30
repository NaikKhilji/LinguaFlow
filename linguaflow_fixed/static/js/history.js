/**
 * LinguaFlow — history.js
 * Paginated translation history with delete, clear-all, favorites, TTS, copy.
 */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const historyList       = document.getElementById('historyList');
  const historyPagination = document.getElementById('historyPagination');
  const historyLoading    = document.getElementById('historyLoading');
  const historyAlertBox   = document.getElementById('historyAlertBox');
  const clearAllBtn       = document.getElementById('clearAllBtn');

  let currentPage = 1;

  /* ── Load History ─────────────────────────────────────────────────────── */
  async function loadHistory(page = 1) {
    historyLoading.style.display = 'block';
    historyList.innerHTML = '';
    historyPagination.innerHTML = '';

    const res = await apiFetch(`/history?page=${page}&per_page=10`);
    historyLoading.style.display = 'none';

    if (!res.ok) {
      showAlert(historyAlertBox, res.data.error || 'Failed to load history.', 'error');
      return;
    }

    const data = res.data;
    currentPage = data.current_page;

    if (!data.items || data.items.length === 0) {
      historyList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🕐</div>
          <div class="empty-title">No translations yet</div>
          <div class="empty-text">Your translation history will appear here.</div>
          <a href="/" class="btn btn-primary" style="margin-top:1.25rem;">Start Translating</a>
        </div>`;
      return;
    }

    // Render items
    data.items.forEach((item, i) => {
      const card = renderTranslationCard(item, {
        showDeleteBtn: true,
        onDelete: handleDelete,
        onFavoriteToggle: handleFavoriteToggle
      });
      // Stagger animation
      card.style.animationDelay = `${i * 40}ms`;
      historyList.appendChild(card);
    });

    // Pagination
    renderPagination(historyPagination, data, (newPage) => loadHistory(newPage));

    // Show total count
    if (data.total > 0) {
      clearAlert(historyAlertBox);
    }
  }

  /* ── Delete Single Item ───────────────────────────────────────────────── */
  async function handleDelete(id, cardEl) {
    if (!confirm('Delete this translation from your history?')) return;

    cardEl.style.opacity = '0.4';
    cardEl.style.pointerEvents = 'none';

    const res = await apiFetch(`/history/${id}`, { method: 'DELETE' });

    if (res.ok) {
      cardEl.style.transition = 'all 0.3s ease';
      cardEl.style.maxHeight = cardEl.offsetHeight + 'px';
      requestAnimationFrame(() => {
        cardEl.style.maxHeight = '0';
        cardEl.style.opacity = '0';
        cardEl.style.marginBottom = '0';
        cardEl.style.padding = '0';
        cardEl.style.overflow = 'hidden';
      });
      setTimeout(() => {
        cardEl.remove();
        // If page is now empty, reload
        if (historyList.children.length === 0) {
          loadHistory(Math.max(1, currentPage - 1));
        }
      }, 350);
    } else {
      cardEl.style.opacity = '1';
      cardEl.style.pointerEvents = '';
      showAlert(historyAlertBox, res.data.error || 'Failed to delete item.', 'error');
    }
  }

  /* ── Toggle Favorite ──────────────────────────────────────────────────── */
  async function handleFavoriteToggle(id, btn) {
    btn.disabled = true;
    const res = await apiFetch(`/favorite/${id}`, { method: 'POST' });
    btn.disabled = false;

    if (res.ok) {
      const isFav = res.data.is_favorite;
      btn.classList.toggle('active', isFav);
      const svg = btn.querySelector('svg');
      if (svg) {
        svg.setAttribute('fill', isFav ? 'var(--warning)' : 'none');
        svg.setAttribute('stroke', isFav ? 'var(--warning)' : 'currentColor');
      }
      // Update button text node (after SVG)
      const textNodes = [...btn.childNodes].filter(n => n.nodeType === 3);
      if (textNodes.length > 0) textNodes[0].textContent = isFav ? ' Saved' : ' Save';
    } else {
      showAlert(historyAlertBox, 'Failed to update favorites.', 'error');
    }
  }

  /* ── Clear All ────────────────────────────────────────────────────────── */
  clearAllBtn.addEventListener('click', async () => {
    const confirmed = confirm(
      'Are you sure you want to delete your ENTIRE translation history? This cannot be undone.'
    );
    if (!confirmed) return;

    setLoading(clearAllBtn, true);

    const res = await apiFetch('/history/clear', { method: 'DELETE' });
    setLoading(clearAllBtn, false);

    if (res.ok) {
      showAlert(historyAlertBox,
        `✓ Cleared ${res.data.deleted_count} translation(s) from history.`, 'success');
      loadHistory(1);
    } else {
      showAlert(historyAlertBox, res.data.error || 'Failed to clear history.', 'error');
    }
  });

  /* ── Init ─────────────────────────────────────────────────────────────── */
  loadHistory(1);
});
