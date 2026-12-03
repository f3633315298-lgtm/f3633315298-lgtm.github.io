(() => {
  const courses = [...document.querySelectorAll('.course')];
  const entries = [...document.querySelectorAll('[data-chapter]')];
  const search = document.getElementById('search');
  const status = document.getElementById('status');
  const browse = document.getElementById('browse');
  const empty = document.getElementById('empty');
  const prefix = 'lmlyd.guide.lesson.';
  let current, lesson;
  let tasks = new Map();
  let recordsAvailable = true;
  function reloadTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem('lmlyd.study.desktop.v1'));
      if (saved && !Array.isArray(saved.state?.tasks)) throw Error('invalid record');
      tasks = new Map((saved?.state?.tasks || []).map(t => [t.id, t.phase]));
      recordsAvailable = true;
    } catch { recordsAvailable = false; tasks = new Map(); }
  }
  function done(el) {
    if (el.dataset.record) return tasks.get(el.dataset.record) === 5;
    try { return localStorage.getItem(prefix + el.id) === '1'; } catch { return false; }
  }
  function lessons(course) { return [...course.querySelectorAll('.lesson')]; }
  function firstPending(course) {
    const all = lessons(course);
    return all.find(el => el.dataset.record && tasks.has(el.dataset.record) && !done(el))
      || all.find(el => !done(el)) || all[0];
  }
  function progress() {
    for (const [i, course] of courses.entries()) {
      const all = lessons(course);
      const completed = all.filter(done).length;
      const unavailable = !recordsAvailable && !!all[0].dataset.record;
      const description = unavailable ? '原工作台进度暂时无法读取' :
        (all[0].dataset.record ? '已验收 ' : '已学 ') + completed + ' / ' + all.length + ' 节';
      course.querySelector('.shortprogress').textContent = description;
      entries[i].dataset.count = unavailable ? '—' : completed + '/' + all.length;
      entries[i].setAttribute('aria-label',course.querySelector('h1').textContent+'，'+description);
      for (const el of all) {
        const step = course.querySelector('[data-step="'+el.id+'"]');
        step.classList.toggle('done', done(el));
        const button = el.querySelector('[data-finish]');
        if (button) {
          button.setAttribute('aria-pressed', String(done(el)));
          button.textContent = done(el) ? '已学完 · 撤销标记' : '标记本节已学';
        }
      }
    }
  }
  function drawer(open) {
    document.body.classList.toggle('browsing',open);
    browse.setAttribute('aria-expanded',String(open));
  }
  const corpus = courses.map(c => c.textContent.toLocaleLowerCase());
  function filter() {
    const term=search.value.trim().toLocaleLowerCase();
    let count=0;
    entries.forEach((a,i)=>{
      a.hidden=!!term && !corpus[i].includes(term);
      if (!a.hidden) count++;
    });
    for (const group of document.querySelectorAll('.chapter-group')) {
      group.hidden= !group.querySelector('[data-chapter]:not([hidden])');
      group.open=term ? !group.hidden : group.id===current?.dataset.stage;
    }
    status.textContent=term ? '找到 '+count+' 门课程' : '';
    empty.hidden=count!==0;
    if(current) current.hidden=count===0;
    const results=document.getElementById('hits');
    results.replaceChildren();
    if (!term) return;
    for (const el of document.querySelectorAll('.lesson,.paperbox,[id^="reading-"]')) {
      const haystack= el.id.startsWith('reading-') ? el.nextElementSibling?.textContent : el.textContent;
      if (!haystack?.toLocaleLowerCase().includes(term)) continue;
      const a=document.createElement('a');
      a.href='#'+el.id;
      a.textContent=(el.querySelector('h2,h4')?.textContent || el.nextElementSibling?.textContent || '').trim();
      results.append(a);
      if(results.children.length===12)break;
    }
  }
  function show() {
    const target=document.getElementById(location.hash.slice(1));
    let course=target?.closest('.course');
    if(!course && target?.matches('.chapter-group')) course=document.getElementById(target.querySelector('[data-chapter]').dataset.chapter);
    if(!course) {
      try { course=courses.find(c=>c.id===localStorage.getItem('lmlyd.guide.lastCourse')); } catch {}
      course ||= courses[0];
    }
    try { localStorage.setItem('lmlyd.guide.lastCourse',course.id); } catch {}
    const selected=target?.closest('.lesson') || firstPending(course);
    current=course;lesson=selected;
    if (!target?.closest('.resources') && !(new URLSearchParams(location.search).get('q') && !target)) {
      try {
        localStorage.setItem('lmlyd.guide.resume.v1', JSON.stringify({
          id: selected.id,
          course: course.querySelector('h1').textContent.trim(),
          title: selected.querySelector('h2').textContent.trim()
        }));
      } catch {}
    }
    course.querySelector('.toggle-lessons').setAttribute('aria-expanded','false');
    for(const item of courses) item.hidden=item!==course;
    for(const item of lessons(course))item.hidden=item!==selected;
    for(const entry of entries) {
      if(entry.dataset.chapter===course.id)entry.setAttribute('aria-current','page');
      else entry.removeAttribute('aria-current');
    }
    for(const a of course.querySelectorAll('[data-step]')){
      if(a.dataset.step===selected.id)a.setAttribute('aria-current','step');
      else a.removeAttribute('aria-current');
    }
    for(const group of document.querySelectorAll('.chapter-group')) group.open=group.id===course.dataset.stage;
    const resource=target?.closest('.resources');
    for(let el=target;el;el=el.parentElement) if(el.tagName==='DETAILS')el.open=true;
    if(!resource) course.querySelector('.resources').open=false;
    search.value='';filter();drawer(false);
    document.title=selected.querySelector('h2').textContent+' · '+course.querySelector('h1').textContent+' · 拾光';
    requestAnimationFrame(()=>{if(resource)target.scrollIntoView();else window.scrollTo(0,0)});
  }
  const hits=document.createElement('div');hits.id='hits';status.after(hits);
  browse.addEventListener('click',()=>drawer(!document.body.classList.contains('browsing')));
  search.addEventListener('input',filter);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){drawer(false);browse.focus()}});
  document.addEventListener('click',e=>{
    const toggle=e.target.closest('.toggle-lessons');
    if(toggle) toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
    const b=e.target.closest('[data-finish]');
    if(b && lesson.contains(b)){
      try { if(done(lesson))localStorage.removeItem(prefix+lesson.id);else localStorage.setItem(prefix+lesson.id,'1');progress(); }
      catch {current.querySelector('.shortprogress').textContent='浏览器无法保存本节标记，请检查存储权限。'}
    }
    const a=e.target.closest('a[href^="#"]');
    if(a && a.hash===location.hash)show();
  });
  function refresh(){reloadTasks();progress()}
  window.addEventListener('hashchange',show);
  window.addEventListener('storage', refresh);
  window.addEventListener('pageshow', refresh);
  refresh();show();
  document.body.classList.add('interactive');
  const query=new URLSearchParams(location.search).get('q');
  if(query){search.value=query;filter();drawer(true)}
})();
