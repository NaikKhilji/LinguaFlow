/**
 * LinguaFlow — favorites.js
 * Displays starred translations with pagination and unfavorite toggle.
 */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const favList       = document.getElementById('favList');
  const favPagination = document.getElementById('favPagination');
  const favLoading    = document.getElementById('favLoading');
  const favAlertBox   = document.getElementById('favAlertBox');

  let currentPage = 1;

  async function loadFavorites(page = 1) {
    favLoading.style.display = 'block';
    favList.innerHTML = '';
    favPagination.innerHTML = '';

    const res = await apiFetch(`/favorites?page=${page}&per_page=10`);
    favLoading.style.display = 'none';

    if (!res.ok) {
      showAlert(favAlertBox, res.data.error || 'Failed to load favorites.', 'error');
      return;
    }

    const data = res.data;
    currentPage = data.current_page;

    if (!data.items || data.items.length === 0) {
      favList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⭐</div>
          <div class="empty-title">No favorites yet</div>
          <div class="empty-text">Star any translation to save it here for quick access.</div>
          <a href="/" class="btn btn-primary" style="margin-top:1.25rem;">Start Translating</a>
        </div>`;
      return;
    }

    data.items.forEach((item, i) => {
      // Force is_favorite true since these are all favorites
      item.is_favorite = true;
      const card = renderTranslationCard(item, {
        showDeleteBtn: false, // no delete from favorites view
        onFavoriteToggle: handleUnfavorite
      });
      card.style.animationDelay = `${i * 40}ms`;
      favList.appendChild(card);
    });

    renderPagination(favPagination, data, (newPage) => loadFavorites(newPage));
  }

  async function handleUnfavorite(id, btn) {
    btn.disabled = true;
    const res = await apiFetch(`/favorite/${id}`, { method: 'POST' });
    btn.disabled = false;

    if (res.ok) {
      if (!res.data.is_favorite) {
        // Removed from favorites — animate out
        const card = btn.closest('.history-item');
        if (card) {
          card.style.transition = 'all .3s ease';
          card.style.opacity = '0';
          card.style.transform = 'translateX(30px)';
          setTimeout(() => {
            card.remove();
            if (favList.children.length === 0) {
              loadFavorites(Math.max(1, currentPage - 1));
            }
          }, 300);
        }
      }
    } else {
      showAlert(favAlertBox, 'Failed to update favorites.', 'error');
    }
  }

  loadFavorites(1);
});
