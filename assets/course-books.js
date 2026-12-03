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
  const resume = document.getElementById('resume-lesson');
  const resumeKey = 'lmlyd.guide.resume.v1';
  function restoreLesson() {
    if (!resume) return;
    resume.setAttribute('href', '/core/sequence/');
    resume.textContent = '按顺序学课程';
    try {
      const last = JSON.parse(localStorage.getItem(resumeKey));
      if (!/^c-[1-9]\d*-l[1-9]\d*$/.test(last?.id) || typeof last.title !== 'string' || typeof last.course !== 'string') return;
      resume.hash = last.id;
      resume.textContent = '继续学习 · ' + last.course + ' · ' + last.title;
    } catch {}
  }
  function restore() {
    restoreLesson();
    try { mark(localStorage.getItem(key)); } catch {}
  }
  for (const book of books) {
    book.addEventListener('click', () => {
      mark(book.dataset.courseBook);
      try { localStorage.setItem(key, book.dataset.courseBook); } catch {}
    });
  }
  window.addEventListener('pageshow', restore);
  window.addEventListener('storage', e => { if (e.key === key || e.key === resumeKey || e.key === null) restore(); });
  restore();
})();
