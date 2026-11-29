(() => {
  const books = [...document.querySelectorAll('[data-course-book]')];
  const key = 'lmlyd.home.lastCourse.v1';
  function mark(id) {
    for (const book of books) {
      const latest = book.dataset.courseBook === id;
      book.classList.toggle('last-opened', latest);
      book.querySelector('.read-mark').hidden = !latest;
    }
  }
  function restore() {
    try { mark(localStorage.getItem(key)); } catch {}
  }
  for (const book of books) {
    book.addEventListener('click', () => {
      mark(book.dataset.courseBook);
      try { localStorage.setItem(key, book.dataset.courseBook); } catch {}
    });
  }
  window.addEventListener('pageshow', restore);
  window.addEventListener('storage', e => { if (e.key === key) restore(); });
  restore();
})();
