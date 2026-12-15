(() => {
  const atlas = document.getElementById('overview');
  const navigation = document.getElementById('year-links');
  const links = Array.from(navigation.querySelectorAll('a'));
  const sheets = new Map(links.map(link => [link.hash, document.getElementById(link.hash.slice(1))]));

  function selectYear(hash) {
    for (const link of links) {
      const current = link.hash === hash;
      sheets.get(link.hash).hidden = !current;
      if (current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  function restoreYear() {
    const hash = location.hash;
    const target = document.getElementById(hash.slice(1));
    const sheet = target?.closest('.year-sheet');
    if (sheet) {
      selectYear('#' + sheet.id);
      target.scrollIntoView({block: 'start'});
    } else if (!hash || !navigation.querySelector('[aria-current]')) {
      selectYear(links[0].hash);
    }
  }

  navigation.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    selectYear(link.hash);
    const sheet = sheets.get(link.hash);
    sheet.querySelector('h3').focus({preventScroll: true});
    sheet.scrollIntoView({block: 'start'});
  });

  atlas.classList.add('switchable');
  window.addEventListener('hashchange', restoreYear);
  restoreYear();
})();
